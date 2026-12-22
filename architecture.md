# Kiri — Architecture

Kiri is a multi-vendor marketplace. Each vendor gets a storefront, buyers check out from one cart, and stock is never oversold.

## 1. The system in one picture

```mermaid
flowchart LR
  UI[React app] -->|REST + cookie| API[Express API]
  API --> DB[(MongoDB replica set)]
  API -->|create payment| GW[Mock payment gateway]
  GW -->|signed webhook| API
  JOB[Expiry job, every 30s] --> DB
```

## 2. Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React, Vite, React Router | Fast setup, simple routing |
| Backend | Node.js, Express | Required, small and clear |
| Database | MongoDB, Mongoose | Transactions need a replica set (Atlas provides one) |
| Auth | JWT in an httpOnly cookie, bcrypt | Scripts in the page cannot read the token |
| Validation | Zod | One schema per request |
| Tests | Vitest, Supertest, mongodb-memory-server (replica set) | Real database behaviour, no setup |
| Payments | Built-in mock gateway | No account or tunnel needed, webhook logic is still real |

## 3. Folder structure

```
kiri/
├── client/src/
│   ├── api/          # one fetch wrapper + one file per resource
│   ├── components/   # ui/ (Card, StatCard, Table, Button) and charts/ (Heatmap, SegmentBar)
│   ├── features/     # auth, marketplace, checkout, vendor, admin
│   └── styles/       # tokens.css
└── server/
    ├── src/
    │   ├── routes/       # URL to controller
    │   ├── controllers/  # read request, send response
    │   ├── services/     # business rules (checkout, inventory, payment)
    │   ├── models/       # Mongoose schemas
    │   ├── middleware/   # auth, role, validate, error
    │   ├── validators/   # Zod schemas
    │   ├── jobs/         # expireReservations.js
    │   ├── app.js
    │   └── server.js
    └── tests/
```

Rule: **routes → controllers → services → models.** Business rules live only in services.

## 4. Data model

Money is stored as integer paise, never decimals.

| Collection | Key fields | Indexes |
| --- | --- | --- |
| users | name, email, passwordHash, role (`buyer`, `vendor`, `admin`) | email unique (lowercased, trimmed) |
| stores | ownerId, name, slug, bio, avatarUrl, status (`pending`, `approved`, `suspended`) | slug unique (lowercased), ownerId unique |
| products | storeId, name, pricePaise, stock, reserved, imageUrl, active | storeId |
| orders | buyerId, items[], totalPaise, status, expiresAt, idempotencyKey, createdAt, paidAt, expiredAt | (buyerId, idempotencyKey) unique; (status, expiresAt); items.storeId |
| webhookevents | eventId, type, orderId, receivedAt | eventId unique |

`orders.items[]` copies `productId, storeId, name, pricePaise, qty, fulfilment` (`pending` or `shipped`) so old orders do not change when a product is edited. `stock` and `reserved` are non-negative integers; deactivating a product sets `active: false` without releasing existing reservations. Daily order heatmaps aggregate on `createdAt`.

## 5. Inventory lock

`available = stock - reserved`. The rule `0 ≤ reserved ≤ stock` must always hold.

Checking and reserving happen in **one** database operation, so two buyers cannot both take the last item:

```js
const product = await Product.findOneAndUpdate(
  { _id: productId, active: true,
    $expr: { $gte: [{ $subtract: ['$stock', '$reserved'] }, qty] } },
  { $inc: { reserved: qty } },
  { session, returnDocument: 'after' }
);
if (!product) throw new AppError(409, 'OUT_OF_STOCK');
```

All cart items are reserved inside one transaction, after verifying each item's store has `status: 'approved'` (returning `409 STORE_UNAVAILABLE` otherwise). If any item fails, none are held.

Editing stock uses the same atomic pattern so it cannot race with concurrent checkouts:

```js
const updated = await Product.findOneAndUpdate(
  { _id: productId, storeId, reserved: { $lte: newStock } },
  { $set: { stock: newStock } },
  { returnDocument: 'after' }
);
if (!updated) throw new AppError(409, 'STOCK_BELOW_RESERVED');
```

## 6. Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: stock reserved (10 min)
  pending --> paid: success webhook
  pending --> failed: failure webhook
  pending --> expired: timer
  failed --> refund_required: success arrives late
  expired --> refund_required: success arrives late
```

| Transition | Stock effect |
| --- | --- |
| to `paid` | `stock -= qty`, `reserved -= qty` |
| to `failed` or `expired` | `reserved -= qty` |
| to `refund_required` | none |

Every transition filters on the current status, inside a transaction. If the webhook and the expiry job run at the same moment, only one wins. Late `failure` webhooks arriving after `paid`, `expired`, or `refund_required` (and duplicate `success` webhooks after `paid`) are `200` no-ops. Suspending a store hides it from public listings and blocks new checkouts, while existing `pending` orders still settle or expire normally.

A MongoDB TTL index is **not** used for expiry, because deleting a record would not release its stock.

## 7. Checkout and webhook flow

1. The client sends product IDs, quantities and an `Idempotency-Key`. It never sends prices.
   - Replaying the same `(buyerId, idempotencyKey)` with the same cart returns the existing order (`200`); reusing it with a different cart payload returns `409`.
2. The server checks that each store is approved, reserves stock and creates a `pending` order.
3. The buyer chooses "Pay" or "Fail" on the mock payment screen.
4. The mock gateway signs the event body with HMAC-SHA256 and posts it to the webhook (keeping `WEBHOOK_SECRET` strictly server-side; the UI triggers replays via `/api/mock-gateway/replay`).
5. The webhook uses `express.raw({ type: 'application/json' })` mounted before `express.json()` and verifies the signature against the **raw body** with `crypto.timingSafeEqual`.
6. In one transaction it saves `eventId`, updates the order and updates stock.
7. A repeated `eventId` hits the unique index and returns `200` with no changes.

## 8. API

| Method and path | Access | Purpose |
| --- | --- | --- |
| GET `/api/health` | public | Health check (`{ status: 'ok' }`) |
| POST `/api/auth/register`, `/login`, `/logout` | public | Accounts (`role: 'admin'` rejected with `400`) |
| GET `/api/auth/me` | signed in | Current user |
| GET `/api/stores` | public | List approved stores |
| GET `/api/stores/:slug` | public | Storefront and its active products |
| GET `/api/products` | public | Marketplace list, search, paging (approved stores only) |
| GET, POST, PATCH `/api/vendor/store` | vendor | View, create, or edit own store |
| GET, POST `/api/vendor/products` | vendor | List, add |
| PATCH `/api/vendor/products/:id` | vendor | Edit, restock, deactivate |
| GET `/api/vendor/orders` | vendor | List orders containing vendor's items (filtered to own items) |
| GET `/api/vendor/stats` | vendor | Sales figures (own items only) |
| PATCH `/api/vendor/orders/:id/ship` | vendor | Mark own items shipped |
| GET `/api/admin/stats`, `/stores` | admin | Platform overview |
| PATCH `/api/admin/stores/:id` | admin | Approve or suspend |
| POST `/api/checkout` | buyer | Reserve and create order |
| GET `/api/orders` | signed in | List current buyer's orders |
| GET `/api/orders/:id` | owner | Order status |
| POST `/api/mock-gateway/pay` | owner, mock mode | Simulate payment (`404` when `PAYMENTS_MODE !== 'mock'`) |
| POST `/api/mock-gateway/replay` | owner, mock mode | Re-send last webhook with the same `eventId` (`404` outside mock mode) |
| POST `/api/webhooks/payment` | signature | Payment result |

## 9. Errors and security

- One error shape: `{ "error": { "code", "message", "details" } }`
- Codes: 400 validation, 401 not signed in, 403 wrong role, 404 missing, 409 out of stock, store unavailable, stock below reserved, or duplicate
- A vendor's `storeId` comes from the signed-in user, never from the request body; cross-vendor edits return `404`
- Stock cannot be edited below the reserved quantity (enforced atomically)
- Auth cookies use `httpOnly`, `SameSite=Lax`, and `Secure` in production; CORS allows only `CLIENT_URL` with `credentials: true`
- `imageUrl` and `avatarUrl` must use `http:` or `https:` schemes only
- Secrets live in `.env`, which is git-ignored
