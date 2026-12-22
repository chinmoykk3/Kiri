# Kiri — Multi-Vendor Marketplace (MERN)

> **Status:** Phases 0–6 implemented and verified (30/30 automated server tests passing, ESLint/Prettier/Vite build green). Fill in the Code0 development log and run the 3-minute demo script below before submission.

Small sellers get their own storefront without building a website. Buyers shop across stores with one cart, and stock is held during checkout so it cannot be oversold.

## Features

- Separate storefronts at `/s/:slug`
- Buyer, vendor and admin roles with their own dashboards
- 10-minute inventory lock at checkout
- Signed, repeat-safe checkout webhooks
- "Annual report" style statistics
- INR (`₹`) pricing stored as integer paise

**Stack:** MongoDB, Express, React, Node.js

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
| 1 | **Understanding** (after phase 1): "Trace a login request from the React form to MongoDB and list each file." | | | |
| 2 | **API creation:** "Plan and build POST /api/checkout from architecture.md, sections 5 to 7." | | | |
| 3 | **Database integration and testing:** "Write a test with 10 parallel checkouts for a product with stock 1." | | | |
| 4 | **Debugging:** "The webhook signature check fails (paste the error). Find the cause before changing code." | | | |
| 5 | **Component development:** "Build the sales Heatmap component following design.md." | | | |

Ways to verify: read the diff, run the tests, call the API yourself, inspect the documents in Atlas, and break the code on purpose to see the test fail.

For activity 4, log a real bug. If a different one comes up, record that one.
