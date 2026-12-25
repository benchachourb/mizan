// The public demo: the whole app, Python included, served as plain files from a folder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const DIST = path.join(__dirname, '../frontend/dist');
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(DIST, name.replace(/^\/mizan\//, '') || 'index.html');
  if (!name.startsWith('/mizan/') || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  let url = process.env.URL; // or an address where it is already online
  if (!url) { await new Promise((done) => server.listen(0, done)); url = `http://localhost:${server.address().port}/mizan/`; }
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  page.setDefaultTimeout(40000);
  await page.goto(url);
  await page.locator('.tools select').selectOption('en');
  let started = Date.now();

  // Open a shop, add a product, sell it for cash.
  await page.getByLabel('Shop name').fill('Corner grocery');
  await page.getByLabel('Phone or email').fill('0555 12 34 56');
  await page.getByLabel('Choose a password').fill('password1');
  await page.getByRole('button', { name: 'Open my shop' }).click();
  await page.getByRole('button', { name: 'Add my first product' }).click();
  console.log(`first visit ready in ${Date.now() - started} ms`);
  await page.getByLabel('Product', { exact: true }).fill('Bread');
  await page.getByLabel('Selling price').fill('15');
  await page.getByLabel('How many do you have?').fill('2');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Start selling' }).click();
  const sell = async () => {
    await page.getByRole('button', { name: 'All products' }).click();
    await page.locator('.product', { hasText: 'Bread' }).click();
    await page.getByRole('button', { name: 'View cart' }).click();
    await page.getByRole('button', { name: 'Cash' }).click();
    await page.getByRole('button', { name: 'Payment received' }).click();
    await page.getByRole('button', { name: 'New sale' }).click();
  };
  await sell();

  // The shop is still there after a reload, and without a connection.
  const sales = () => page.evaluate(async () => (await (await fetch('/api/sales')).json()).total);
  await page.reload();
  await page.locator('.tabs').waitFor();
  assert.equal(await sales(), 1);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByText('Scan a product').waitFor(); await page.locator('.product').waitFor({ state: 'attached' });
  await context.setOffline(true);
  started = Date.now();
  await page.reload();
  await page.getByText('Scan a product').waitFor(); await page.locator('.product').waitFor({ state: 'attached' });
  console.log(`offline visit ready in ${Date.now() - started} ms`);
  await sell();
  assert.equal(await sales(), 2);
  assert.match(await page.locator('.product .out, .product.out').first().innerText(), /Bread/);
  await context.setOffline(false);

  // The sample shop: recent sales, a chart, a CSV file, and settings that stay locked.
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Look around a sample shop' }).click();
  await page.goto(`${url}#dashboard`);
  await page.locator('.chart').waitFor();
  await page.goto(`${url}#sales`);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('a.button', { hasText: 'CSV' }).click()]);
  assert.ok(fs.readFileSync(await file.path(), 'utf8').split('\n').length > 100);
  assert.equal(await page.evaluate(async () => (await fetch('/api/shop', { method: 'PUT', headers: { 'X-Mizan': '1', 'Content-Type': 'application/json' }, body: '{"name":"x"}' })).status), 403);

  assert.deepEqual(problems, []);
  await browser.close();
  server.close();
  console.log('Browser demo passed');
})().catch((e) => { console.error(e); process.exit(1); });
