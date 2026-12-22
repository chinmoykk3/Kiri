# Kiri — Multi-Vendor Marketplace (MERN)

> **Status:** All phases (0–7) implemented and verified — 30/30 automated server tests passing, ESLint/Prettier/Vite build green, and all 5 Code0 activities logged below. Add screenshots or a short demo link before final submission.

Small sellers get their own storefront without building a website. Buyers shop across stores with one cart, and stock is held during checkout so it cannot be oversold.

## Features

- Separate storefronts at `/s/:slug`
- Buyer, vendor and admin roles with their own dashboards
- 10-minute inventory lock at checkout
- Signed, repeat-safe checkout webhooks
- "Annual report" style statistics
- INR (`₹`) pricing stored as integer paise

**Stack:** MongoDB (Mongoose), Express.js, React.js (Vite, React Router), Node.js, Zod, bcryptjs, jsonwebtoken, Vitest, Supertest, `mongodb-memory-server` (replica set), ESLint, Prettier

## Documentation

- [architecture.md](architecture.md) — system diagram, folder layers, schema, inventory lock, order lifecycle, API table, security
- [design.md](design.md) — tokens, typography, Editorial Tech Wrapped bento layout, components, accessibility
- [plan.md](plan.md) — scope, build phases, and all 21 passing test cases
- [brain.md](brain.md) — pitch, invariants, trade-offs, and likely reviewer questions

## Prerequisites

- Node.js LTS (20.19+ or 22.12+)
- MongoDB replica set (MongoDB Atlas free tier is the easiest)
- [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)
- A Frigga account for Code0
- One signed-in coding agent CLI, which Code0 requires: Claude Code, OpenAI Codex, GitHub Copilot CLI or Cursor

## Setup

```bash
# root (linting and formatting)
npm install

# server
cd server && npm install
cp .env.example .env
# add your MongoDB replica set URI (include /kiri before ?) plus random secrets
npm run seed      # creates admin account (admin@kiri.local; set ADMIN_PASSWORD in prod)
npm run dev       # http://localhost:5000

# client (second terminal)
cd client && npm install
npm run dev       # http://localhost:5173
```

| Variable | Meaning |
| --- | --- |
| `MONGODB_URI` | Replica set connection string |
| `JWT_SECRET` | Long random string |
| `WEBHOOK_SECRET` | Long random string |
| `PAYMENTS_MODE` | `mock` |
| `RESERVATION_MINUTES` | `10` (use `1` for demos; with the 30s expiry job, holds expire in ~60–90s) |
| `PORT` | Server port (default `5000`) |
| `CLIENT_URL` | Allowed CORS origin (e.g. `http://localhost:5173`) |
| `NODE_ENV` | `development`, `test`, or `production` (controls `Secure` cookie flag) |

## Screenshots & Demo

_Add 4–5 screenshots (Marketplace, Cart, Order Status + mock payment, Vendor bento dashboard with heatmap, Admin approval table) or a short demo recording link here._

## Demo script (3 minutes)

1. Admin approves a new store.
2. Vendor adds a product with stock 1.
3. Two buyers check out. One gets "out of stock".
4. The winner pays. The vendor dashboard updates.
5. Send the webhook again. Nothing changes.

## Testing

- `npm run lint` and `npm run format:check` (from repo root) verify code style and formatting.
- `cd server && npm test`. The 21 test cases are listed in `plan.md` (all passing across 6 test files / 30 tests using `mongodb-memory-server` replica set).

## Known limitations

- Payments are simulated. No money moves.
- `refund_required` orders are handled by hand.
- Expired holds can take up to 30 extra seconds to release.
- The expiry job is designed for a single server.
- Product images are URLs only.
- No email, shipping, taxes, payouts or password reset.
- `npm audit` reports advisories in `server/` dependencies (review before any production deployment).
- The `seed.js` script creates the admin account only; demo stores/products are created via the UI during the demo.

## Code0 development log

The prompts are ready to use. **Fill the last three columns after doing each activity**, with what really happened.

| # | Activity and prompt | How it helped | What I verified | Outcome |
| --- | --- | --- | --- | --- |
| 1 | **Understanding:** "Trace a login request from the React form to MongoDB and list every file and middleware it passes through." | CodeZero mapped the full path across client (`main.jsx` → `App.jsx` → `Layout.jsx` → `LoginPage.jsx` → `AuthContext.jsx` → `api/auth.js` → `api/client.js` → `vite.config.js` proxy) and server (`app.js` → `auth.routes.js` → `validate.js`/`auth.validator.js` → `auth.controller.js`/`asyncHandler.js` → `auth.service.js` → `user.model.js`), distinguishing global middleware (`cors`, `express.json()`, `cookieParser()`) from route-level `validate(loginSchema)`, startup DB setup (`server.js`/`db.js`), and error handling (`error.js`). | Cross-checked each listed file and middleware order: confirmed `requireAuth` is not on `POST /login`, `express.raw()` only matches `/api/webhooks`, and `auth.service.js` explicitly calls `.select('+passwordHash')` before `bcrypt.compare`. | Trace matched the actual implementation with no missing or hallucinated files; confirmed clear separation between layers and the separate mount-time `/api/auth/me` request. |
| 2 | **API & concurrency review:** "Review `server/src/services/checkout.service.js` and `server/src/services/payment.service.js` against `architecture.md` sections 5–7. Identify any edge cases or race conditions." | CodeZero flagged 3 real edge cases: (1) late `payment.succeeded` can transition an overdue `pending` order to `paid` before the 30s expiry job marks it `expired`; (2) `checkout.validator.js` accepts uppercase ObjectIds while `canonicalizeItems()` hashes raw strings without lowercasing, risking `409 IDEMPOTENCY_MISMATCH`; (3) store suspension can commit concurrently between checkout's snapshot read of `store.status` and commit. | Read `payment.service.js` lines 65–105, `checkout.service.js` lines 10–125, and `checkout.validator.js` lines 1–15 directly to confirm all 3 behaviors in code. | Confirmed all 3 findings were accurate (no overselling risk for #1 because stock is still held until expiry). Ready to lowercase ObjectIds and document the snapshot/expiry window trade-offs. |
| 3 | **Database integration & testing:** "Explain how `server/tests/checkout.test.js` tests 10 parallel buyers for stock 1, and suggest one extra edge-case test we missed." | CodeZero accurately explained how the test uses 10 distinct buyers/idempotency keys with `Promise.all`, verifies 1× `201` + 9× `409 OUT_OF_STOCK` and 1 order/reservation, and suggested testing two *concurrent* requests from the same buyer sharing one `Idempotency-Key` (exercising the unique-index race path). | Verified against `server/tests/checkout.test.js` and `checkout.service.js`'s `11000` duplicate-key recovery branch; ran `cd server && npm test` (30/30 passing). | Confirmed existing concurrency test only covered distinct buyers and identified a valuable concurrent-idempotency test gap to add. |
| 4 | **Debugging (real bug):** "Why did `POST /api/checkout` return 400 `Invalid request data.` when the cart had valid items and `client/src/api/client.js` spread `...options` after `headers`? Explain the exact root cause." | CodeZero identified the shallow object-spread overwrite: passing `{ headers: { 'Idempotency-Key': ... } }` replaced the default `headers` object, dropping `Content-Type: application/json`, so `express.json()` left `req.body` unparsed and Zod rejected before checkout logic ran. It also verified the current file already fixes this. | Inspected `client/src/api/client.js` (commit `7aa79f7`), confirmed `const { headers, ...rest } = options` now preserves `Content-Type: application/json`, and re-tested checkout from `/cart` in the browser plus `vite build`. | Root cause confirmed and resolved; `POST /api/checkout` now parses JSON with `Idempotency-Key` intact and creates orders properly. |
| 5 | **Component & accessibility review:** "Review `client/src/components/charts/Heatmap.jsx` against `design.md` for mobile 375px layout, color levels, and accessibility. Suggest or apply one small improvement." | CodeZero verified the horizontal scroll (`min-width: 780px`) and 5 exact `design.md` color levels, and caught an ARIA flaw: `role="img"` on the grid flattens the container so screen readers ignore individual cell `aria-label`s. | Checked `Heatmap.jsx` and `global.css` directly; implemented CodeZero's fix (`aria-hidden="true"` on the visual grid + visually hidden `.sr-only` list of active date/count labels), then ran `lint`, `format:check`, and `vite build`. | Heatmap now stays responsive on `375px` mobile while exposing readable date/order counts to assistive technology. |

Ways to verify: read the diff, run the tests, call the API yourself, inspect the documents in Atlas, and break the code on purpose to see the test fail.

For activity 4, log a real bug. If a different one comes up, record that one.
