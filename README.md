# Mizan · ميزان

[![CI](https://github.com/benchachourb/mizan/actions/workflows/ci.yml/badge.svg)](https://github.com/benchachourb/mizan/actions/workflows/ci.yml)

A multi-shop management platform for small retailers: point of sale, stock, purchases, customer credit,
invoices with VAT, profit reports and a reorder forecast. Arabic (RTL), French and English.
Made for shopkeepers who are not used to software: a phone number opens a shop, and a name and a price are enough to sell.

**[Live demo](https://mizan-demo-ydcu.onrender.com)**: open your own trial shop in three fields, or look around a sample one. The first visit can take about a minute while the free server wakes up.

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

## Put the demo online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/benchachourb/mizan)

`render.yaml` starts a free public demo. Visitors enter a sample shop, whose team and settings are locked, or open
their own trial shop. Everything returns to the original after every restart, and the app says so. For a real shop, use PostgreSQL through `DATABASE_URL`
and leave `DEMO` unset.

| Variable | Meaning | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL or SQLite address | `sqlite:///mizan.db` |
| `COOKIE_SECURE` | `1` behind HTTPS | `0` |
| `ALLOW_SIGNUP` | `0` stops new shops from registering (ignored in the demo) | `1` |
| `DEMO` | `1` for the public demo | `0` |
| `APP_TIMEZONE` | time zone for daily reports | `Africa/Algiers` |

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
- Barcode, category and VAT are optional and stay folded away.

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

GitHub Actions also runs the browser test and starts the Docker setup on every push.

## Project layout

```
backend/app/services.py   business rules: checkout, refunds, purchases, credit
backend/app/routers/      API endpoints
backend/app/models.py     database tables
backend/tests/            API and rule tests
frontend/src/pages/       one file per screen (Pay.tsx: cash, credit and change)
frontend/src/i18n.ts      Arabic, French and English texts
e2e/                      browser test
```

## Known limits

- Tables are created at startup; add Alembic migrations before changing the schema of a live shop.
- The login and sign-up limiters live in memory, so they count per server process. Phone numbers are not verified.
- No password reset, and the sign-up form says so. Refunds cover the whole invoice only.
- Before going online: HTTPS, `COOKIE_SECURE=1`, database backups, and no demo accounts.
- Invoices have not been reviewed against Algerian tax law.
