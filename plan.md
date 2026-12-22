# Kiri — Build Plan

## Problem
Small sellers need an online stall without building their own site, and two buyers must never be sold the same last item.

## Users and workflows
- **Vendor:** register → create store → wait for approval → add products → see orders → mark shipped
- **Buyer:** browse → add to cart → check out → pay → see order status
- **Admin:** approve or suspend stores → see platform totals

## Scope
**In:** three roles, storefronts, inventory lock, mock payment webhook, two dashboards.
**Out:** real money, refunds, payouts, reviews, image uploads, email, shipping rates.

## Phases
Finish and commit each phase before starting the next.

### 0. Setup
- [ ] Install Code0, sign in, connect the repository (see README prerequisites)
- [x] Create `client/` (Vite) and `server/`, ESLint, Prettier, `.env.example`
- [x] Connect to a MongoDB replica set

**Done when:** `GET /api/health` returns ok from the React app.

### 1. Accounts and roles
- [x] User model, register, login, logout, `me`
- [x] `requireAuth` and `requireRole` middleware, central error handler, admin seed script

**Done when:** a buyer calling an admin route gets 403.

### 2. Stores and products
- [x] Store and product models, vendor product CRUD, admin approval

**Done when:** only approved stores show publicly, and vendor A cannot edit vendor B's product.

### 3. Storefront and cart
- [x] Marketplace list, `/s/:slug` storefront, cart in localStorage
- [x] Loading, empty and error states

**Done when:** a cart can hold items from two stores.

### 4. Checkout and inventory lock
- [x] Checkout service with a transaction and idempotency key
- [x] Concurrency test **before** the UI

**Done when:** 10 parallel checkouts for 1 item give exactly 1 success.

### 5. Webhook and expiry
- [x] Mock gateway, signature check, event de-duplication, expiry job
- [x] "Send webhook twice" button backed by `POST /api/mock-gateway/replay` (secret stays server-side)

**Done when:** a repeated event changes nothing.

### 6. Dashboards and design
- [x] Vendor and admin stats with MongoDB aggregation
- [x] Apply `design.md`: tokens, bento grid, heatmap, segmented bar

**Done when:** pages work at 375px and 1440px widths.

### 7. Test, fix, document
- [x] Run the table below, update known limitations
- [ ] Fill the Code0 development log in `README.md` and run the manual 375px / 1440px demo check

## Test plan

| # | Case | Expected | Result |
|---|---|---|---|
| 1 | Register with a used email | 409 | Pass |
| 2 | Register as admin | 400 (rejected by schema) | Pass |
| 3 | Vendor edits another vendor's product | 404 | Pass |
| 4 | Checkout with quantity 0 or -1 | 400 | Pass |
| 5 | Client sends a fake price | Server price used | Pass |
| 6 | 10 parallel buyers, stock 1 | 1 success, 9 get 409 | Pass |
| 7 | One cart item out of stock | Nothing reserved | Pass |
| 8 | Same idempotency key twice (same cart) | One order, returns existing order (200) | Pass |
| 9 | Wrong webhook signature | 401, no change | Pass |
| 10 | Same webhook twice | Stock deducted once | Pass |
| 11 | Payment fails | Hold released | Pass |
| 12 | Hold expires | Hold released, status `expired` | Pass |
| 13 | Success after expiry | `refund_required` | Pass |
| 14 | Unauthenticated call to protected route | 401 | Pass |
| 15 | Buyer calls admin route | 403 | Pass |
| 16 | Vendor sets stock below reserved | 409, stock unchanged | Pass |
| 17 | Checkout item from pending or suspended store | 409, nothing reserved | Pass |
| 18 | Multi-store order: vendor A views stats or ships | Only vendor A's items summed/shipped | Pass |
| 19 | Late failure webhook after `paid` or `expired` | 200, no change | Pass |
| 20 | Mock gateway called when `PAYMENTS_MODE !== 'mock'` | 404 | Pass |
| 21 | Same idempotency key with different cart payload | 409 | Pass |

Fill **Result** only after actually running each case.
