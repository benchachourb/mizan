const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const URL = 'http://127.0.0.1:8123/';
const READY = { dashboard: '.chart', pos: '.search', products: '.list li', customers: '.list li', settings: 'tbody tr >> nth=6' }; // shown once the data is there
const SHOTS = process.env.SHOTS; // optional folder for screenshots

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const visit = async (viewport = { width: 1360, height: 850 }) => {
    const page = await (await browser.newContext({ viewport, locale: 'fr-FR', deviceScaleFactor: SHOTS ? 1.5 : 1 })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
    page.on('dialog', (d) => d.accept());
    await page.goto(URL);
    await page.locator('.tools select').selectOption('en');
    return page;
  };
  const open = async (email, viewport) => {
    const page = await visit(viewport);
    await page.getByRole('button', { name: 'I have an account' }).click();
    await page.getByLabel('Phone or email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('demo1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('.side').waitFor({ state: 'attached' });
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
  const go = async (page, id) => { await page.goto(`${URL}#${id}`); await page.locator(READY[id] ?? 'tbody tr').first().waitFor(); };
  const stock = (page, sku) => page.evaluate(async (q) => (await (await fetch(`/api/products?q=${q}`)).json()).items[0].stock, sku);
  const saleCount = (page) => page.evaluate(async () => (await (await fetch('/api/sales')).json()).total);

  const fits = async (page, what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} overflows`);
  const pay = async (page) => { await page.getByRole('button', { name: 'Cash' }).click(); await page.getByRole('button', { name: 'Payment received' }).click(); };

  // A new shopkeeper on a phone: open a shop, add a product, sell it, sell on credit, get paid.
  const fresh = await visit({ width: 390, height: 800 });
  await fresh.getByLabel('Shop name').fill('Corner grocery');
  await fresh.getByLabel('Phone or email').fill('0555 12 34 56');
  await fresh.getByLabel('Choose a password').fill('password1');
  await fits(fresh, 'sign-up');
  await fresh.getByRole('button', { name: 'Open my shop' }).click();
  await fresh.getByRole('button', { name: 'Add my first product' }).click();
  await fresh.getByLabel('Product', { exact: true }).fill('Bread');
  await fresh.getByLabel('Selling price').fill('15');
  await fresh.getByLabel('How many do you have?').fill('2');
  await fresh.getByRole('button', { name: 'Save' }).click();
  await fresh.getByRole('link', { name: 'Start selling' }).click();
  await fresh.locator('.cart').getByText('Scan a product').waitFor(); // empty until something is scanned or picked
  await fresh.getByRole('button', { name: 'All products' }).click();
  await fresh.locator('.product', { hasText: 'Bread' }).click();
  await fresh.getByRole('button', { name: 'View cart' }).click();
  await fresh.getByRole('button', { name: 'Cash' }).click();
  await fresh.getByLabel('Customer gives you').fill('200');
  await fresh.locator('.change', { hasText: '185' }).waitFor();
  await fresh.getByRole('button', { name: 'Payment received' }).click();
  await fresh.locator('.done .change', { hasText: '185' }).waitFor();
  await fresh.getByRole('button', { name: 'New sale' }).click();
  // A product that is not in the list yet is added while selling.
  await fresh.locator('.search').fill('Milk');
  await fresh.getByRole('button', { name: 'Add it now' }).click();
  assert.equal(await fresh.getByLabel('Product', { exact: true }).inputValue(), 'Milk');
  await fresh.getByLabel('Selling price').fill('120');
  await fresh.getByLabel('How many do you have?').fill('10');
  await fresh.getByRole('button', { name: 'Save' }).click();
  await fresh.getByRole('button', { name: 'View cart' }).click();
  await fresh.getByRole('button', { name: 'Credit' }).click();
  await fresh.getByLabel('Which customer?').fill('Amine');
  await fresh.getByRole('button', { name: 'New customer: «Amine»' }).click();
  await fresh.getByLabel('Paying part now?').fill('20');
  await fresh.getByRole('button', { name: 'Save as credit' }).click();
  await fresh.locator('.done .owed', { hasText: '100' }).waitFor();
  await fresh.getByRole('button', { name: 'New sale' }).click();
  await fresh.goto(`${URL}#customers`);
  await fresh.locator('.list .whole').click();
  await fresh.getByRole('button', { name: 'They paid me' }).click();
  await fresh.getByRole('button', { name: 'Save' }).click();
  await fresh.locator('dialog', { hasText: 'Owes nothing' }).waitFor();
  assert.equal(await saleCount(fresh), 2);

  const owner = await open('owner@demo.dz');
  await owner.locator('.chart').waitFor();
  assert.equal(await owner.locator('.tile').count(), 7);
  await owner.locator('.chart svg').hover({ position: { x: 400, y: 100 } });
  assert.match(await owner.locator('.tip').innerText(), /Sales: .*\n*.*Profit/s);

  // Scan a barcode, lose the answer, retry: exactly one sale.
  await go(owner, 'pos');
  const before = await stock(owner, '6130000001'), salesBefore = await saleCount(owner);
  await owner.locator('.search').fill('6130000001');
  await owner.locator('.search').press('Enter');
  await owner.locator('.cart li').waitFor();
  await owner.route('**/api/sales', async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await pay(owner);
  await owner.getByText('Connection lost').waitFor();
  await owner.keyboard.press('Escape'); // the unanswered sale cannot be left behind
  await owner.getByRole('button', { name: 'Try again' }).click();
  await owner.getByRole('button', { name: 'Invoice and printing' }).click();
  await owner.locator('.invoice').waitFor();
  assert.equal(await stock(owner, '6130000001'), before - 1);
  assert.equal(await saleCount(owner), salesBefore + 1);
  await owner.emulateMedia({ media: 'print' });
  assert.ok(await owner.locator('.invoice').isVisible());
  await owner.emulateMedia({ media: 'screen' });
  await owner.getByRole('button', { name: 'Close' }).click();

  // Sell on credit, then refund.
  await owner.locator('.product:not(.out)').first().click();
  await owner.getByRole('button', { name: 'Credit' }).click();
  assert.ok(await owner.getByRole('button', { name: 'Save as credit' }).isDisabled());
  await owner.locator('.people button').first().click();
  await owner.getByRole('button', { name: 'Save as credit' }).click();
  await owner.getByRole('button', { name: 'New sale' }).click();
  await go(owner, 'sales');
  await owner.locator('tbody .link').first().click();
  await owner.getByRole('button', { name: 'Refund' }).click();
  await owner.locator('.invoice .tag', { hasText: 'Refunded' }).waitFor();
  await owner.getByRole('button', { name: 'Close' }).click();

  // Products, purchases, customers, settings.
  await go(owner, 'products');
  await owner.getByRole('button', { name: 'New product' }).click();
  await owner.locator('summary').click();
  for (const [label, value] of [['Product', 'مربى المشمش 400غ'], ['Barcode', 'T-1'], ['Category', 'حلويات'], ['Cost', '160,50'], ['Selling price', '240'], ['How many', '0']]) await owner.locator('dialog').getByLabel(label).fill(value);
  await owner.getByRole('button', { name: 'Save' }).click();
  await owner.locator('dialog').waitFor({ state: 'detached' });
  await go(owner, 'purchases');
  await owner.getByRole('button', { name: 'Record a delivery' }).click();
  await owner.getByLabel('Supplier').fill('E2E');
  await owner.locator('dialog input[type=search]').fill('T-1');
  await owner.getByRole('button', { name: '+ مربى المشمش 400غ' }).click();
  await owner.locator('dialog').getByLabel('Quantity').fill('7');
  await owner.getByRole('button', { name: 'Save' }).click();
  await owner.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await stock(owner, 'T-1'), 7);
  await go(owner, 'customers');
  await owner.locator('.list .whole').first().click();
  assert.match(await owner.getByRole('link', { name: 'Remind on WhatsApp' }).getAttribute('href'), /^https:\/\/wa\.me\/\?text=/);
  await owner.getByRole('button', { name: 'They paid me' }).click();
  await owner.getByRole('button', { name: 'Save' }).click();
  await owner.getByText('Saved').waitFor();
  await go(owner, 'settings');

  // The cashier sees three pages only, and every page fits a phone in Arabic.
  const cashier = await open('cashier@demo.dz', { width: 390, height: 800 });
  assert.deepEqual(await cashier.locator('.tabs a').allInnerTexts(), ['Sell', 'Credit', 'Invoices']);
  // A handheld barcode reader types fast, wherever the cursor is.
  const till = await open('owner@demo.dz');
  const read = async (code, end = true) => { await till.keyboard.type(code); if (end) await till.keyboard.press('Enter'); };
  const qty = (n) => till.waitForFunction((n) => document.querySelector('.cart .stepper input')?.value === n, String(n));
  await till.locator('.chart').waitFor();
  await read('6130000001'); // from the dashboard: opens the sale with the product in it
  await qty(1);
  await till.locator('.cart h2').click(); // the cursor is nowhere
  await read('6130000001'); await qty(2);
  await till.locator('.search').focus();
  await read('6130000001'); await read('6130000001'); await qty(4); // two in a row
  assert.equal(await till.locator('.search').inputValue(), '');
  await read('6130000001', false); await qty(5); // a reader that sends no Enter
  await till.locator('.cart .stepper input').focus();
  await read('6130000001'); await qty(6); // the code does not end up in the quantity
  // The reader thinks the keyboard is American, the computer is set to French.
  await till.evaluate(() => { for (const d of '6130000001') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'à&é"\'(-è_ç'[d], code: `Digit${d}`, bubbles: true })); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await qty(7);
  // A person typing is not a reader.
  await till.locator('.search').pressSequentially('6130000002', { delay: 110 });
  assert.equal(await till.locator('.search').inputValue(), '6130000002');
  await till.locator('.search').fill('');
  await read('3017620422003'); // unknown goods: a new product with its barcode
  assert.equal(await till.getByLabel('Barcode (optional)').inputValue(), '3017620422003');
  await till.getByLabel('Product', { exact: true }).focus();
  await till.getByRole('button', { name: 'Reader', exact: true }).click();
  await till.getByText('Pass the product').waitFor();
  await read('5449000000996');
  await till.getByText('Barcode read').waitFor();
  assert.equal(await till.getByLabel('Barcode (optional)').inputValue(), '5449000000996');
  assert.equal(await till.getByLabel('Product', { exact: true }).inputValue(), '');
  await till.getByRole('button', { name: 'Close' }).last().click();
  await pay(till); await till.locator('.done').waitFor();
  await read('6130000001'); await qty(1); // the next customer
  assert.equal(await till.locator('dialog').count(), 0);
  await go(till, 'products'); await read('6130000001');
  assert.equal(await till.getByLabel('Barcode (optional)').inputValue(), '6130000001');
  await till.goto(`${URL}#purchases`); await till.reload(); await till.getByRole('button', { name: 'Record a delivery' }).click();
  await read('6130000001'); await read('6130000001');
  await till.waitForFunction(() => document.querySelector('.line input')?.value === '2');
  await till.goto(`${URL}#settings`); await till.reload(); await till.locator('.reader').waitFor();
  await read('ABC-12345'); await till.locator('.reader .code', { hasText: 'ABC-12345' }).waitFor();

  // The camera: a drawn EAN-13 stands in for the picture.
  await till.evaluate(() => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const flip = (s) => s.replace(/./g, (c) => 1 - c), back = (s) => [...s].reverse().join('');
    const SETS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = canvas.getContext('2d');
    const paint = () => {
      const code = window.shown;
      g.fillStyle = '#ddd'; g.fillRect(0, 0, 1280, 720);
      if (!code) return;
      const d = [...code].map(Number), left = d.slice(1, 7).map((n, i) => (SETS[d[0]][i] === 'L' ? L[n] : back(flip(L[n])))).join(''), right = d.slice(7).map((n) => flip(L[n])).join('');
      g.fillStyle = '#222'; [...`101${left}01010${right}101`].forEach((b, i) => { if (b === '1') g.fillRect(355 + i * 6, 240, 6, 240); });
    };
    setInterval(paint, 50); paint();
    navigator.mediaDevices.getUserMedia = async () => (window.stream = canvas.captureStream(20));
  });
  const show = (code) => till.evaluate((c) => { window.shown = c; }, code);
  const camera = () => till.getByRole('button', { name: 'Scan with the camera' }).last().click();
  const go2 = async (id) => { await till.evaluate((h) => { location.hash = h; }, id); };
  await go2('products'); await till.locator('.list li').first().waitFor();
  await till.getByRole('button', { name: 'New product' }).click();
  await camera(); await show('5449000000996');
  await till.getByText('Barcode read').waitFor(); // the camera closes by itself
  assert.equal(await till.locator('dialog').count(), 1);
  assert.equal(await till.getByLabel('Barcode (optional)').inputValue(), '5449000000996');
  assert.equal(await till.evaluate(() => window.stream.getTracks()[0].readyState), 'ended');
  await till.getByLabel('Product', { exact: true }).fill('Soda can'); await till.getByLabel('Selling price').fill('70'); await till.getByLabel('How many do you have?').fill('9');
  await till.getByRole('button', { name: 'Save' }).click(); await till.locator('dialog').waitFor({ state: 'detached' });
  await go2('pos'); await till.locator('.product').first().waitFor();
  await camera(); await till.locator('.camera-note', { hasText: 'Soda can' }).waitFor();
  await till.waitForTimeout(1500); await qty(1); // still in front of the camera: counted once
  await show(''); await till.waitForTimeout(1700); await show('5449000000996'); await qty(2);
  await till.getByRole('button', { name: 'Close' }).last().click();
  await till.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
  await camera(); await till.getByText('The camera is blocked').waitFor();

  // The customer's screen: a second window shows the sale, and takes barcodes too.
  {
    const till2 = await open('cashier@demo.dz'); await till2.locator('.product').first().waitFor();
    const [screen] = await Promise.all([till2.waitForEvent('popup'), till2.getByRole('button', { name: 'Customer screen' }).click()]);
    await screen.getByText('Welcome').waitFor();
    await till2.locator('.product:not(.out)').first().click(); await till2.locator('.product:not(.out)').nth(1).click();
    await screen.locator('.bill li').nth(1).waitFor();
    assert.equal(await screen.locator('.sum strong').innerText(), await till2.locator('.total strong').innerText());
    await screen.keyboard.type('5449000000996'); await screen.keyboard.press('Enter'); // read in the customer's window
    await screen.locator('.bill li', { hasText: 'Soda can' }).waitFor();
    await screen.reload(); await screen.locator('.bill li').nth(2).waitFor(); // still there
    await till2.evaluate(() => { location.hash = 'customers'; });
    await screen.getByText('Welcome').waitFor();
    await screen.close();
  }

  // Two devices, one shop: what the cashier sells changes the owner's screen, without touching it.
  const boss = await open('owner@demo.dz'), staff = await visit({ width: 390, height: 800 });
  await boss.evaluate(() => { location.hash = 'settings'; });
  const row = boss.locator('.people li', { hasText: 'cashier@demo.dz' });
  await boss.evaluate(() => { navigator.share = async ({ text }) => { window.sent = text; }; });
  await row.getByRole('button', { name: 'Send the link' }).click();
  await staff.goto(/http\S+/.exec(await boss.evaluate(() => window.sent))[0]);
  assert.equal(await staff.getByLabel('Phone or email').inputValue(), 'cashier@demo.dz');
  await staff.getByLabel('Password', { exact: true }).fill('demo1234'); await staff.getByRole('button', { name: 'Sign in' }).click();
  await staff.locator('.search').waitFor();
  assert.ok(!staff.url().includes('login='));
  await boss.evaluate(() => { location.hash = 'products'; }); await boss.locator('.list li').first().waitFor();
  const seen = async () => boss.locator('.list').innerText(), shelves = await seen();
  await boss.waitForTimeout(500);
  await staff.evaluate(async () => {
    const { items } = await (await fetch('/api/products?size=200')).json(), product = items.sort((a, b) => a.name.localeCompare(b.name));
    for (const p of product.slice(0, 5)) await fetch('/api/sales', { method: 'POST', headers: { 'X-Mizan': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: `live-${p.id}-0123456789`, customer_id: null, discount: 0, paid: p.price, lines: [{ product_id: p.id, qty: 1 }] }) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); });
  });
  for (let i = 0; i < 70 && await seen() === shelves; i++) await boss.waitForTimeout(200);
  assert.notEqual(await seen(), shelves);

  const phone = await open('manager@demo.dz', { width: 390, height: 800 });
  await phone.evaluate(() => localStorage.setItem('lang', 'ar'));
  await phone.reload();
  for (const id of ['dashboard', 'pos', 'sales', 'products', 'purchases', 'customers']) {
    await go(phone, id);
    await fits(phone, id);
    assert.equal(await phone.evaluate(() => document.documentElement.dir), 'rtl');
    await shot(phone, `phone-${id}`);
  }
  if (SHOTS) {
    await go(phone, 'pos');
    await phone.locator('.switch button').nth(1).click();
    for (const i of [0, 1, 4]) await phone.locator('.product:not(.out)').nth(i).click();
    await shot(phone, 'phone-pos');
    await phone.locator('.basket .primary').click(); await shot(phone, 'phone-cart');
    await phone.locator('.pay .primary').click(); await phone.locator('.chips.wrap button').nth(2).click(); await shot(phone, 'phone-pay');
    await phone.locator('.ways button').nth(1).click(); await shot(phone, 'phone-credit');
    const guest = await visit({ width: 390, height: 800 });
    await guest.evaluate(() => localStorage.setItem('lang', 'ar')); await guest.reload(); await guest.locator('form').waitFor(); await guest.waitForTimeout(300);
    await shot(guest, 'phone-signup');
    await guest.setViewportSize({ width: 1360, height: 850 }); await shot(guest, 'signup-ar');
    await fresh.evaluate(() => localStorage.setItem('lang', 'ar')); await fresh.reload();
    await go(fresh, 'customers'); await fresh.locator('.list .whole').click(); await fresh.waitForTimeout(400); await shot(fresh, 'phone-account');
  }

  if (SHOTS) {
    for (const [lang, theme] of [['ar', 'light'], ['en', 'dark']]) {
      await owner.evaluate(([l, t]) => { localStorage.setItem('lang', l); localStorage.setItem('theme', t); }, [lang, theme]);
      await go(owner, 'dashboard'); await owner.reload(); await owner.locator('.chart').waitFor();
      await shot(owner, `dashboard-${lang}`);
      await go(owner, 'pos');
      for (const i of [1, 2, 5]) await owner.locator('.product:not(.out)').nth(i).click();
      await shot(owner, `pos-${lang}`);
      await go(owner, 'sales'); await owner.locator('tbody .link').nth(4).click(); await owner.locator('.invoice').waitFor();
      await shot(owner, `invoice-${lang}`);
    }
  }
  assert.deepEqual(problems, []);
  await browser.close();
  console.log('E2E passed');
})().catch((e) => { console.error(e); process.exit(1); });
