# Mizan · ميزان

[![CI](https://github.com/benchachourb/mizan/actions/workflows/ci.yml/badge.svg)](https://github.com/benchachourb/mizan/actions/workflows/ci.yml)

A multi-shop management platform for small retailers: point of sale, stock, purchases, customer credit,
invoices with VAT, profit reports and a reorder forecast. Arabic (RTL), French and English.
Made for shopkeepers who are not used to software: a phone number opens a shop, and a name and a price are enough to sell.

**[Open Mizan](https://mizan-phi-two.vercel.app/)**: look around a sample shop of your own (made-up data, deleted after a day), or open a real one. It runs on Vercel with a PostgreSQL database.

There is also [a version without a server](https://benchachourb.github.io/mizan/): the same Python backend runs inside your browser and keeps working without a connection.

![Dashboard](docs/dashboard.webp)
![Point of sale](docs/pos.webp)

<img src="docs/phone-signup.webp" width="200" alt="Opening a shop"> <img src="docs/phone-pos.webp" width="200" alt="Selling on a phone"> <img src="docs/phone-pay.webp" width="200" alt="Cash, with the change to give back"> <img src="docs/phone-dashboard.webp" width="200" alt="Home on a phone">

*Screenshots show a demo shop with generated data.*

**[اقرأ بالعربية](README.ar.md)**

**Stack:** Python 3.13 · FastAPI · SQLAlchemy 2 · PostgreSQL or SQLite · React 19 · TypeScript · Vite · Docker

## Try it

```bash
cd frontend && npm ci && npm run build && cd ../backend
pip install -r requirements-dev.txt
python -m app.seed                                # demo shop, 90 days of invented sales
uvicorn --factory app.main:create_app             # http://127.0.0.1:8000
```

Demo accounts, password `demo1234`: `owner@demo.dz`, `manager@demo.dz`, `cashier@demo.dz`.
API docs: `/api/docs`. With Docker: `DB_PASSWORD=choose-one docker compose up --build`.

## The demo in the browser

`npm run build:browser` (in `frontend/`) makes a folder of plain files that GitHub Pages serves. It holds the interface, the unchanged
FastAPI backend, and [Pyodide](https://pyodide.org), which runs Python in the page. Requests to `/api/` go to a worker instead of a
server, and the SQLite database is saved in the browser after every change. The code is in `frontend/src/browser/`.

The first visit downloads about 12 MB and is ready a few seconds later. Later visits use the saved copy.

## One database for the whole staff

A real shop needs a server and PostgreSQL. Everyone then signs in from their own phone or computer and sees the same products,
stock, sales and customer credit. A sale on one device appears on the others within about 12 seconds.

To put it online with [Vercel](https://vercel.com) and [Neon](https://neon.com):

1. Import this repository in Vercel. `vercel.json` and `pyproject.toml` hold the settings.
2. In the project, open *Storage*, create a Neon database in Frankfurt and connect it. This sets `DATABASE_URL`.
3. Redeploy, open the site, and register the shop. The tables are created on the first start.
4. Add the staff in *Shop and team*, and send each one the sign-in link. The owner can also set a new password for them there.

Vercel's free plan is for personal, non-commercial use. A shop that earns money needs a paid plan or another host, for example with the `Dockerfile`.

| Variable | Meaning | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL or SQLite address | `sqlite:///mizan.db` |
| `COOKIE_SECURE` | `1` behind HTTPS | `0` (`1` on Vercel) |
| `ALLOW_SIGNUP` | `0` stops new shops from registering (do this once yours is open) | `1` |
| `SMTP_USER`, `SMTP_PASSWORD` | the mail account that sends password codes; without them recovery is off | none |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | for a provider other than Gmail (TLS from the start) | `smtp.gmail.com`, `465`, the user |
| `SAMPLE_VISITS` | `1` lets visitors open a sample shop | `0` (`1` on Vercel) |
| `APP_TIMEZONE` | time zone for daily reports | `Africa/Algiers` |

### A forgotten password

Type the phone number or email of the account, and a six-digit code goes to its recovery email. The code lasts 15 minutes, takes five tries
and works once. Setting a new password signs the account out everywhere. Text messages are not used, because they cost money: people who sign in
with a phone number add an email when they register or in *Shop and team*. With Gmail, create an account for the shop, turn on 2-step verification,
make an [app password](https://support.google.com/accounts/answer/185833), and save it as `SMTP_PASSWORD`. The code is in `backend/app/recovery.py`.

## On a phone

The interface adapts to small screens. Once the app is online over HTTPS, open it in the phone's browser and
choose *Add to Home Screen*: it opens full screen with its own icon. It needs a connection to work.

## Easy for a first-time user

- Sign-up asks for the shop's name, a phone number or email, and a password. Every spelling of a phone number
  (`0555 12 34 56`, `+213555123456`, Arabic digits) opens the same account.
- A new shop shows its next step only: add a product, or load ten samples, then make a first sale.
- A product missing from the list, or a stock count that is wrong, is fixed without leaving the sale.
- Payment is one of two buttons: *Cash*, which works out the change, or *Credit*, which asks who.
- Old debts can be copied from a paper notebook, and a WhatsApp reminder is written for you.
- A USB or Bluetooth barcode reader works at once, wherever the cursor is: scan and the product is in the cart. An unknown code opens a new product with its barcode filled in. French (AZERTY) and Arabic keyboards are handled, and Settings has a place to test the reader. The code is in `frontend/src/scanner.ts`.
- On a phone the sale starts as an empty list that fills with every scan, with the total always in sight. *All products* shows the goods to tap instead.
- *Customer screen* shows the customer what they are buying and the total, in large type: in a second window for a monitor turned to them, or over the whole phone or tablet. It never shows costs or stock.
- The phone's camera reads barcodes too, on the sale, product and delivery screens. Android's built-in reader is used where it exists, [ZXing](https://github.com/zxing-js/library) elsewhere. Pictures never leave the phone. The camera needs an `https` address.
- Category and VAT are optional and stay folded away.

## What each role can do

| | Cashier | Manager | Owner |
|---|---|---|---|
| Sell, add customers, record debts and payments | ✓ | ✓ | ✓ |
| Discount | up to 10% | ✓ | ✓ |
| See sales | own only | ✓ | ✓ |
| Costs, products, purchases, refunds, reports, CSV | | ✓ | ✓ |
| Team, shop details, activity log | | | ✓ |

## Design decisions

- **No overselling.** Every operation that moves stock or money first locks the shop's row
  (`backend/app/services.py`). A test fires 12 sales at once at 5 units: 5 succeed, 7 are refused.
- **A lost connection never sells twice.** Each cart has a request ID. Retrying returns the first sale.
- **Money is integer centimes.** VAT is computed in integer arithmetic, with discounts shared across rates.
- **History is append-only.** Stock equals the sum of its movements, and a customer's debt equals the sum of
  their ledger. A test checks both over generated activity.
- **Shops are isolated.** Every lookup is filtered by shop; another shop's ID answers 404.
- **Old invoices never change.** Each line copies the name, price, cost and VAT rate at the time of sale.
- **Sign-in:** scrypt passwords, HttpOnly SameSite cookies, hashed session tokens, and a required header against CSRF.

## Tests

```bash
cd backend && python -m pytest                    # SQLite
TEST_DATABASE_URL=postgresql+psycopg://… python -m pytest   # an EMPTY database: it is wiped
bash e2e/run.sh                                   # real browser, from opening a shop to a refund
```

`node e2e/browser.cjs` tests the browser demo: opening a shop, selling, reloading, and selling again without a connection.
GitHub Actions runs all of these and starts the Docker setup on every push.

## Project layout

```
backend/app/services.py   business rules: checkout, refunds, purchases, credit
backend/app/routers/      API endpoints
backend/app/models.py     database tables
backend/tests/            API and rule tests
frontend/src/pages/       one file per screen (Pay.tsx: cash, credit and change)
frontend/src/browser/      the demo without a server
frontend/src/i18n.ts      Arabic, French and English texts
e2e/                      browser test
```

## Known limits

- The browser demo keeps one copy per browser. Use it in one tab at a time, and clearing the browser's data erases it.
- Tables are created at startup; add Alembic migrations before changing the schema of a live shop.
- Phone numbers are not verified.
- An owner with no recovery email cannot reset a forgotten password. Refunds cover the whole invoice only.
- Before going online: HTTPS, `COOKIE_SECURE=1`, database backups, and no demo accounts.
- Invoices have not been reviewed against Algerian tax law.
