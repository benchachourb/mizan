const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const URL = 'http://127.0.0.1:8123/';
const READY = { dashboard: '.chart', pos: '.product', settings: 'tbody tr >> nth=6' }; // shown once the data is there
const SHOTS = process.env.SHOTS; // optional folder for screenshots

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const open = async (email, viewport = { width: 1360, height: 850 }) => {
    const page = await (await browser.newContext({ viewport, locale: 'fr-FR', deviceScaleFactor: SHOTS ? 1.5 : 1 })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(m.text()));
    page.on('dialog', (d) => d.accept());
    await page.goto(URL);
    await page.locator('.tools select').selectOption('en');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('demo1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('.side').waitFor({ state: 'attached' });
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
  const go = async (page, id) => { await page.goto(`${URL}#${id}`); await page.locator(READY[id] ?? 'tbody tr').first().waitFor(); };
  const stock = (page, sku) => page.evaluate(async (q) => (await (await fetch(`/api/products?q=${q}`)).json()).items[0].stock, sku);
  const saleCount = (page) => page.evaluate(async () => (await (await fetch('/api/sales')).json()).total);

  const owner = await open('owner@demo.dz');
  await owner.locator('.chart').waitFor();
  assert.equal(await owner.locator('.tile').count(), 6);
  await owner.locator('.chart svg').hover({ position: { x: 400, y: 100 } });
  assert.match(await owner.locator('.tip').innerText(), /Revenue: .*\n*.*Gross profit/s);

  // Scan a barcode, lose the answer, retry: exactly one sale.
  await go(owner, 'pos');
  const before = await stock(owner, '6130000001'), salesBefore = await saleCount(owner);
  await owner.locator('.search').fill('6130000001');
  await owner.locator('.search').press('Enter');
  await owner.locator('.cart li').waitFor();
  await owner.route('**/api/sales', async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await owner.getByRole('button', { name: 'Complete sale' }).click();
  await owner.getByText('Connection lost').waitFor();
  await owner.getByRole('button', { name: 'Try again' }).click();
  await owner.locator('.invoice').waitFor();
  assert.equal(await stock(owner, '6130000001'), before - 1);
  assert.equal(await saleCount(owner), salesBefore + 1);
  await owner.emulateMedia({ media: 'print' });
  assert.ok(await owner.locator('.invoice').isVisible());
  await owner.emulateMedia({ media: 'screen' });
  await owner.getByRole('button', { name: 'Close' }).click();

  // Sell on credit, then refund.
  await owner.locator('.product:enabled').first().click();
  await owner.getByLabel('Paid').fill('0');
  await owner.getByRole('button', { name: 'Complete sale' }).click();
  await owner.getByText('Pick a customer').waitFor();
  await owner.getByLabel('Customer').selectOption({ index: 1 });
  await owner.getByRole('button', { name: 'Complete sale' }).click();
  await owner.locator('.invoice').waitFor();
  await owner.getByRole('button', { name: 'Close' }).click();
  await go(owner, 'sales');
  await owner.locator('tbody .link').first().click();
  await owner.getByRole('button', { name: 'Refund' }).click();
  await owner.locator('.invoice .tag', { hasText: 'Refunded' }).waitFor();
  await owner.getByRole('button', { name: 'Close' }).click();

  // Products, purchases, customers, settings.
  await go(owner, 'products');
  await owner.getByRole('button', { name: '+ Add' }).click();
  for (const [label, value] of [['Name', 'مربى المشمش 400غ'], ['Barcode', 'T-1'], ['Category', 'حلويات'], ['Cost', '160,50'], ['Price', '240']]) await owner.locator('dialog').getByLabel(label).fill(value);
  await owner.getByRole('button', { name: 'Save' }).click();
  await owner.locator('dialog').waitFor({ state: 'detached' });
  await go(owner, 'purchases');
  await owner.getByRole('button', { name: 'New purchase' }).click();
  await owner.getByLabel('Supplier').fill('E2E');
  await owner.locator('dialog input[type=search]').fill('T-1');
  await owner.getByRole('button', { name: '+ مربى المشمش 400غ' }).click();
  await owner.locator('dialog').getByLabel('Quantity').fill('7');
  await owner.getByRole('button', { name: 'Save' }).click();
  await owner.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await stock(owner, 'T-1'), 7);
  await go(owner, 'customers');
  await owner.locator('tbody .link').first().click();
  await owner.getByRole('button', { name: 'Record payment' }).click();
  await owner.getByText('Saved').waitFor();
  await go(owner, 'settings');

  // The cashier sees three pages only, and every page fits a phone in Arabic.
  const cashier = await open('cashier@demo.dz', { width: 390, height: 800 });
  await cashier.getByRole('button', { name: /Menu/ }).click();
  assert.deepEqual(await cashier.locator('.side nav a').allInnerTexts().then((a) => a.map((x) => x.split('\n').pop())), ['Point of sale', 'Sales', 'Customers']);
  const phone = await open('manager@demo.dz', { width: 390, height: 800 });
  await phone.evaluate(() => localStorage.setItem('lang', 'ar'));
  await phone.reload();
  for (const id of ['dashboard', 'pos', 'sales', 'products', 'purchases', 'customers']) {
    await go(phone, id);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${id} overflows`);
    assert.equal(await phone.evaluate(() => document.documentElement.dir), 'rtl');
    if (id === 'dashboard' || id === 'pos') await shot(phone, `phone-${id}`);
  }

  if (SHOTS) {
    for (const [lang, theme] of [['ar', 'light'], ['en', 'dark']]) {
      await owner.evaluate(([l, t]) => { localStorage.setItem('lang', l); localStorage.setItem('theme', t); }, [lang, theme]);
      await go(owner, 'dashboard'); await owner.reload(); await owner.locator('.chart').waitFor();
      await shot(owner, `dashboard-${lang}`);
      await go(owner, 'pos');
      for (const i of [1, 2, 5]) await owner.locator('.product:enabled').nth(i).click();
      await shot(owner, `pos-${lang}`);
      await go(owner, 'sales'); await owner.locator('tbody .link').nth(4).click(); await owner.locator('.invoice').waitFor();
      await shot(owner, `invoice-${lang}`);
    }
  }
  assert.deepEqual(problems, []);
  await browser.close();
  console.log('E2E passed');
})().catch((e) => { console.error(e); process.exit(1); });
