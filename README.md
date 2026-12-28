# Kiri — Multi-Vendor Marketplace Software and event stall system


**Small sellers get their own storefront without building a website. Buyers shop across independent stalls with one cart, and stock is held during checkout so items cannot be oversold.**

- **Live Demo:** [https://kiri-pi.vercel.app](https://kiri-pi.vercel.app)
- **Repository:** [https://github.com/chinmoykk3/Kiri](https://github.com/chinmoykk3/Kiri)

> **Why Kiri?** Independent makers and micro-sellers often cannot justify building and maintaining a standalone e-commerce site, while buyers prefer checking out from multiple shops in a single order. Kiri solves both problems with instant storefronts at `/s/:slug`, atomic multi-store checkout reservations, signed idempotent webhooks, and role-specific dashboards for buyers, vendors, and admins.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture & Project Structure](#architecture--project-structure)
- [Data Model & Core Invariants](#data-model--core-invariants)
- [API Reference](#api-reference)
- [Frontend Routes](#frontend-routes)
- [Prerequisites](#prerequisites)
- [Setup & Running Locally](#setup--running-locally)
- [Environment Variables](#environment-variables)
- [Google Sign-In Setup](#google-sign-in-setup)
- [Deploy on Vercel (Vercel Services)](#deploy-on-vercel-vercel-services)
- [Performance Optimizations](#performance-optimizations)
- [Testing & Code Quality](#testing--code-quality)
- [Demo Script (3 Minutes)](#demo-script-3-minutes)
- [Screenshots & Demo](#screenshots--demo)
- [Known Limitations & Mocked Scope](#known-limitations--mocked-scope)
- [Code0 Development Log](#code0-development-log)
- [Additional Documentation](#additional-documentation)

---

## Features

### Marketplace & Storefronts
- **Dedicated vendor storefronts** at `/s/:slug` with cover banner heroes (contrast scrim), stall bio, avatar, and active catalog.
- **Vendor advertisement banner carousel** on the marketplace home (fixed-height responsive carousel, no slide numbering clutter).
- **Horizontal scroll-snap Stores carousel** displaying approved stalls for quick storefront browsing.
- **4 marketplace view modes** (`Grid`, `Compact`, `List`, `Table`) persisted in `localStorage` (`kiri_market_view`), with a **6-column × 5-row grid** (`limit=30` products per page; responsive collapse from 6 → 4 → 3 → 2 → 1 columns).
- **Header search bar** synced with the URL query (`/?q=...`) using regex-escaped server-side search and pagination.
- **30 built-in editorial SVG store avatars** (`/avatars/avatar-01.svg`–`avatar-30.svg`) selectable via an avatar picker—no external URL required.
- **Persistent shopping cart** (`localStorage`) spanning multiple stores in one order, with an **add-to-cart confirmation toast**.
- **INR (`₹`) pricing** stored everywhere as integer paise to prevent floating-point rounding bugs.

### Checkout, Reservations & Webhooks
- **Atomic inventory lock during checkout:** MongoDB replica-set transactions execute conditional `$expr: stock - reserved >= qty` updates per item, guaranteeing zero overselling even under parallel checkout races.
- **10-minute reservation window** (configurable via `RESERVATION_MINUTES`) with a live countdown timer on the order status page.
- **Idempotent checkout** via the `Idempotency-Key` header: carts are canonicalized (ObjectIds lowercased, duplicates merged, items sorted) and SHA-256 hashed. Replays return `200` with the original order; changed payloads with the same key return `409 IDEMPOTENCY_MISMATCH`.
- **Server-side price & store verification:** Checkout always snapshots DB prices and rejects unapproved/suspended stores.
- **HMAC-SHA256 signed webhooks** verified against the raw request body (`express.raw`) using `crypto.timingSafeEqual` before `express.json()` parses the body.
- **Repeat-safe payment handling:** Duplicate `eventId` deliveries return `200` as a no-op; late `payment.succeeded` after `failed`/`expired` marks the order `refund_required` without re-deducting stock; late failures are ignored safely.
- **In-app mock payment gateway** (`/api/mock-gateway/pay` and `/replay`) lets reviewers simulate Pay, Fail, and double-webhook replay directly from `/orders/:id` while keeping `WEBHOOK_SECRET` strictly server-side (`404` outside `PAYMENTS_MODE=mock`).
- **Automatic reservation expiry job** (`expireReservations.js`) releases held stock atomically every 30 seconds on long-running Node servers.

### Authentication & Security
- **Cookie-based JWT sessions** (`kiri_token`, `httpOnly`, `SameSite=Lax`, `Secure` in production) with `buyer`, `vendor`, and `admin` role enforcement (`requireAuth`, `requireRole`).
- **Public signup guard:** `POST /api/auth/register` rejects attempts to self-assign the `admin` role with `400`.
- **Email OTP verification & password reset** via Nodemailer + Gmail SMTP (`EMAIL_MODE=smtp`), with a zero-setup console fallback (`EMAIL_MODE=mock`). OTPs use `crypto.randomInt`, HMAC-SHA256 hashing, `timingSafeEqual`, 10-minute TTL, 60-second resend cooldown, max 5 attempts, and single-use deletion.
- **Sign in with Google** via Google Identity Services (GIS) and server-side ID token verification (`google-auth-library`). Checks `email_verified`, links matching existing accounts without overwriting roles, and blocks `admin` accounts from Google sign-in. When `VITE_GOOGLE_CLIENT_ID` is not set, a styled fallback button remains visible and shows a clear setup notice.
- **Input validation & error normalization:** Zod validates bodies, query strings, and ObjectId params across routes; Mongo duplicate-key (`11000`) and `CastError` map cleanly to `409 DUPLICATE` and `400 INVALID_ID`.
- **Image upload safety:** Supports `http:`/`https:` URLs and canvas-compressed raster data URLs (`jpeg`/`jpg`/`png`/`webp`/`gif`, max ~350k chars), explicitly rejecting SVG data URLs and `javascript:` URLs.

### Vendor Dashboard (`/vendor`)
- **Self-serve stall onboarding** with slug validation and the 30-avatar picker.
- **Editorial Tech Wrapped bento layout** showing revenue, paid orders, units sold, low-stock alerts (`<= 3`), stock held now, a **364-day activity heatmap** (with screen-reader-accessible active-day list), and a **top-5 revenue segment bar**.
- **Edit stall profile & dual banners:** Update store bio, avatar, storefront cover banner (`bannerUrl`), and marketplace advertisement banner (`adBannerUrl`).
- **Full product CRUD** with either **image upload** (client-side canvas compression) or **image URL**, stock guards preventing `stock < reserved` (`409`), and deletion guard blocking removal while units are reserved (`409 PRODUCT_RESERVED`).
- **Inventory search & filter chips** plus **order filtering & CSV export**.
- **Strict multi-store isolation:** Vendors only see and ship (`arrayFilters`) their own line items on mixed-store paid orders, with `vendorSubtotalPaise` scoped to their store.
- **Zero-flash workflow:** Parallel `Promise.allSettled` initial load (1 round-trip) with in-place state updates and silent background stats refresh on save.

### Offline Store Billing / POS (`/vendor/billing`)
- **Walk-in counter billing:** Dedicated full-width POS register for vendors who also run physical stores—bill catalog items (DB-snapshotted prices) or quick custom walk-in charges.
- **Shared inventory safety:** Atomic replica-set transaction deducts stock only from **unreserved** inventory (`$expr: stock - reserved >= qty`), guaranteeing walk-ins can never steal stock held by online buyers.
- **Discounts, GST & cash change:** Flat INR discount, optional GST/tax (`0%`, `5%`, `12%`, `18%`), `Cash` / `UPI` / `Card` payment methods, and a live cash-received / change-due calculator.
- **Idempotency & voiding:** Per-bill `Idempotency-Key` prevents duplicate deductions; voiding a bill (`PATCH /api/vendor/bills/:id/void`) marks it `void` and atomically restores catalog stock.
- **Printable thermal receipts & history:** Clean `80mm` receipt modal (`@media print`), searchable/filterable bill history, payment-method summary KPIs, and CSV export.
- **Unified revenue view:** Vendor dashboard displays combined revenue with an `Online · Offline (bills)` breakdown.

### Admin Dashboard (`/admin`)
- **Platform bento overview:** Total revenue, orders, stores by status, `refund_required` counter, and top-5 `revenueByStore` segment bar, with a manual `Refresh data` button.
- **Store moderation:** Search/filter stores and approve or suspend stalls.
- **Order oversight & manual refunds:** Filter orders, export CSV, and transition `refund_required` orders to `refunded`.
- **Product moderation:** Search/filter all products, hide/show listings (`active`), or delete unreserved products.
- **User management:** Search/filter users by role and safely delete accounts (blocks deleting self/admins, buyers with pending orders, or vendors with reserved stock; transactionally cascades deleted vendor's store, products, and OTP codes).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 6, React Router 7, CSS design tokens (`Editorial Tech Wrapped`), Google Identity Services |
| **Backend** | Node.js (ESM), Express 4, Zod, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `dotenv` |
| **Database** | MongoDB (replica set) with Mongoose 8 (transactions, compound indexes, TTL indexes, aggregations) |
| **Auth & Email** | `google-auth-library` (Google ID token verification), Nodemailer (Gmail SMTP / mock mode) |
| **Testing** | Vitest 3, Supertest 7, `mongodb-memory-server` 12 (in-memory replica set) |
| **Quality** | ESLint 9 (`eslint-plugin-react`, `eslint-plugin-react-hooks`), Prettier 3 |
| **Deployment** | Vercel Services (`client` + `server` on a single domain via `vercel.json`) |

---

## Architecture & Project Structure

Kiri follows a strict layered backend architecture: **`routes → controllers → services → models`**, paired with feature-sliced React modules on the client.

```mermaid
flowchart LR
  Browser["React 19 SPA (client/)"] -->|"/api/* (cookies + JSON)"| Express["Express 4 API (server/src/app.js)"]
  Express --> MW["CORS, DB connect, raw/json parser, Zod, Auth"]
  MW --> Ctrl["Controllers"]
  Ctrl --> Svc["Services (Transactions, HMAC, OTP, Aggregations)"]
  Svc --> DB[("MongoDB Replica Set (7 Collections)")]
  Svc --> SMTP["Nodemailer (Gmail SMTP / Mock)"]
  Svc --> Google["Google OAuth Verify (google-auth-library)"]
  MockGW["Mock Gateway (/api/mock-gateway)"] -->|"Signed HMAC-SHA256"| Webhook["Webhook (/api/webhooks/payment)"]
  Webhook --> Svc
  Job["Expiry Job (30s interval, Node host)"] --> Svc
```

```text
Kiri/
├── vercel.json                       # Vercel Services config (client + server)
├── eslint.config.js                  # Shared ESLint flat config
├── .prettierrc                       # Prettier formatting rules
├── package.json                      # Root lint/format scripts
├── brain.md                          # Pitch, invariants, trade-offs, Q&A
├── architecture.md                   # Detailed architecture, schema, flows
├── design.md                         # Design system & accessibility spec
├── plan.md                           # Build phases & 21 test cases
├── client/
│   ├── index.html                    # App shell & favicon/brand icons
│   ├── vite.config.js                # Local dev proxy (/api -> localhost:5000)
│   ├── public/
│   │   ├── favicon.ico               # Brand favicon
│   │   ├── apple-touch-icon.png      # Touch icon
│   │   ├── kiri-icon.png             # Square brand mark
│   │   ├── kiri-wordmark.png         # Header wordmark
│   │   └── avatars/                  # 30 built-in SVG store avatars
│   └── src/
│       ├── App.jsx                   # Routes & context providers
│       ├── main.jsx                  # Entry point
│       ├── api/                      # apiFetch, cachedGet, dedup & domain clients
│       ├── components/
│       │   ├── Layout.jsx            # Header search, nav, verify banner, toast
│       │   ├── charts/               # Heatmap.jsx, SegmentBar.jsx
│       │   └── ui/                   # AvatarPicker, ProductImageInput, Card, Button, StatCard
│       ├── features/
│       │   ├── auth/                 # Login, Register, VerifyEmail, ForgotPassword, Google button
│       │   ├── marketplace/          # MarketplacePage, VendorBanner, StorefrontPage, ProductCard
│       │   ├── checkout/             # CartContext, CartPage, OrdersPage, OrderStatusPage
│       │   ├── vendor/               # VendorDashboardPage & VendorBillingPage (POS, receipts, CSV)
│       │   └── admin/                # AdminDashboardPage (moderation, refunds, users, CSV)
│       ├── styles/                   # tokens.css, global.css
│       └── utils/                    # money.js (paise -> ₹ formatting)
└── server/
    ├── vitest.config.js
    ├── src/
    │   ├── app.js                    # Express app factory & default export (Vercel entrypoint)
    │   ├── server.js                 # Local Node entrypoint + 30s expiry scheduler
    │   ├── config/db.js              # Cached Mongoose connection helper
    │   ├── data/seedPhotos.json      # Verified Unsplash photo manifest for seeding
    │   ├── jobs/expireReservations.js
    │   ├── middleware/               # auth.js, error.js, validate.js
    │   ├── models/                   # user, store, product, order, invoice, webhookEvent, otpCode
    │   ├── validators/               # Zod schemas (auth, catalog, checkout, payment, billing)
    │   ├── routes/                   # 8 routers mounted under /api/*
    │   ├── controllers/              # Thin HTTP handlers wrapped in asyncHandler
    │   ├── services/                 # Business logic & MongoDB transactions
    │   ├── utils/asyncHandler.js
    │   ├── seed.js                   # Seeds admin account
    │   ├── seedVendors.js            # Seeds Shop 3–20 with banners & 20 items each
    │   └── seedStoreItems.js         # Tops up all 20 stores to 30 items each (600 total)
    └── tests/                        # 10 Vitest suites / 45 tests (in-memory replica set)
```

---

## Data Model & Core Invariants

Seven MongoDB collections power Kiri:

| Collection | Purpose & Key Indexes |
| --- | --- |
| `users` | Auth accounts (`buyer`, `vendor`, `admin`), unique lowercased `email`, optional `passwordHash` (`select: false`) for Google-only users, sparse unique `googleId`, `emailVerified` flag. |
| `stores` | One store per vendor (`ownerId` unique), unique lowercased `slug`, `bio`, `avatarUrl`, `bannerUrl`, `adBannerUrl`, `status` (`pending` \| `approved` \| `suspended`). Index: `{ status: 1, name: 1 }`. |
| `products` | Store catalog items with integer `pricePaise >= 1`, `stock >= 0`, `reserved >= 0`, `imageUrl`, `active`. Indexes: `{ storeId: 1 }`, `{ storeId: 1, active: 1, createdAt: -1 }`, `{ active: 1, createdAt: -1 }`. |
| `orders` | Multi-store orders with snapshotted `items[]` (including per-item `fulfilment: pending \| shipped`), `totalPaise`, `status` (`pending` \| `paid` \| `failed` \| `expired` \| `refund_required` \| `refunded`), `expiresAt`, `idempotencyKey`, `requestHash`. Indexes: unique `{ buyerId: 1, idempotencyKey: 1 }`, `{ status: 1, expiresAt: 1 }`, `{ 'items.storeId': 1 }`. |
| `webhookevents` | Processed payment webhook receipts with unique `eventId` guaranteeing idempotent handling. |
| `otpCodes` | Single-use HMAC-hashed OTPs (`verify_email`, `reset_password`) with unique `{ email: 1, purpose: 1 }` and Mongo TTL index on `expiresAt` (`expireAfterSeconds: 0`). |
| `invoices` | Offline walk-in POS bills (`INV-YYYYMMDD-XXXXXX`) with catalog + custom items, integer paise subtotal/discount/tax/total, `cash \| upi \| card`, cash tendered/change, `status: paid \| void`, and partial-unique `{ storeId: 1, idempotencyKey: 1 }`. |

**Core invariants enforced at the database/service layer:**
1. `0 <= reserved <= stock` at all times.
2. Only approved stores accept new checkout orders.
3. Order item prices and names are always snapshotted from the database—never trusted from the client.
4. One `Idempotency-Key` per buyer maps to exactly one order and one canonical cart hash.
5. Every webhook `eventId` is processed at most once.
6. Vendors can only read, update, delete, or ship their own store's products and line items.

---

## API Reference

All routes are mounted under `/api`. Protected routes rely on the `kiri_token` `httpOnly` cookie.

| Area | Method & Path | Auth / Role | Description |
| --- | --- | --- | --- |
| **Health** | `GET /api/health` | Public | Server status and MongoDB connection state |
| **Auth** | `POST /api/auth/register` | Public | Create `buyer` or `vendor` account (`admin` rejected), send verification OTP |
| | `POST /api/auth/login` | Public | Sign in with email & password, set `httpOnly` JWT cookie |
| | `POST /api/auth/google` | Public | Verify Google ID token (`google-auth-library`) & issue session cookie |
| | `POST /api/auth/logout` | Public | Clear session cookie |
| | `GET /api/auth/me` | Authenticated | Return current user profile |
| | `POST /api/auth/verify-email` | Public | Verify signup email OTP |
| | `POST /api/auth/resend-otp` | Public | Resend OTP (60s cooldown, generic `200`) |
| | `POST /api/auth/forgot-password` | Public | Send password-reset OTP (generic `200`) |
| | `POST /api/auth/reset-password` | Public | Verify reset OTP & update password |
| **Catalog** | `GET /api/stores` | Public | List approved stores (lightweight projection without `bannerUrl`, cached) |
| | `GET /api/stores/:slug` | Public | Public storefront details (with `bannerUrl`) & active products (cached) |
| | `GET /api/products` | Public | Paginated active products with `?q=`, `?page=`, `?limit=` (cached) |
| **Vendor** | `GET /api/vendor/store` | `vendor` | Fetch current vendor's store |
| | `POST /api/vendor/store` | `vendor` | Create a new store (`status: pending`) |
| | `PATCH /api/vendor/store` | `vendor` | Update store profile, avatar, `bannerUrl`, and `adBannerUrl` |
| | `GET /api/vendor/products` | `vendor` | List vendor's own products |
| | `POST /api/vendor/products` | `vendor` | Create a product (supports photo upload or URL) |
| | `PATCH /api/vendor/products/:id` | `vendor` | Update own product (blocks `stock < reserved`) |
| | `DELETE /api/vendor/products/:id` | `vendor` | Delete own product (blocks when `reserved > 0`) |
| | `GET /api/vendor/orders` | `vendor` | List orders filtered strictly to vendor's own line items |
| | `PATCH /api/vendor/orders/:id/ship` | `vendor` | Mark vendor's own items shipped on a `paid` order |
| | `GET /api/vendor/stats` | `vendor` | Vendor bento metrics, offline sales summary, 364-day heatmap, top-5 revenue |
| | `GET /api/vendor/bills` | `vendor` | List offline POS bills with filters & Cash/UPI/Card summary |
| | `GET /api/vendor/bills/:id` | `vendor` | Fetch a single offline bill (own store only) |
| | `POST /api/vendor/bills` | `vendor` | Create walk-in POS bill (atomic unreserved stock deduction, `Idempotency-Key`) |
| | `PATCH /api/vendor/bills/:id/void` | `vendor` | Void a paid bill and atomically restore catalog stock |
| **Admin** | `GET /api/admin/stats` | `admin` | Platform totals, store counts, `refund_required`, top-5 stores |
| | `GET /api/admin/stores` | `admin` | List all stores (`pending`, `approved`, `suspended`) |
| | `PATCH /api/admin/stores/:id` | `admin` | Approve or suspend a store |
| | `GET /api/admin/users` | `admin` | List all users |
| | `DELETE /api/admin/users/:id` | `admin` | Safely delete user (cascades vendor store/products/OTPs) |
| | `GET /api/admin/products` | `admin` | List all products across stores |
| | `PATCH /api/admin/products/:id` | `admin` | Hide or show (`active`) any product |
| | `DELETE /api/admin/products/:id` | `admin` | Delete any unreserved product |
| | `GET /api/admin/orders` | `admin` | List all platform orders |
| | `PATCH /api/admin/orders/:id/refund` | `admin` | Mark a `refund_required` order as `refunded` |
| **Checkout** | `POST /api/checkout` | `buyer` | Transactional stock lock with `Idempotency-Key` header |
| | `GET /api/orders` | Authenticated | List buyer's orders |
| | `GET /api/orders/:id` | Authenticated | Fetch single order detail (owner/admin access) |
| **Payments** | `POST /api/webhooks/payment` | HMAC header | Raw-body verified payment webhook (`payment.succeeded` / `payment.failed`) |
| | `POST /api/mock-gateway/pay` | Authenticated | Simulate payment outcome (`404` unless `PAYMENTS_MODE=mock`) |
| | `POST /api/mock-gateway/replay` | Authenticated | Replay last webhook event to verify idempotency |

---

## Frontend Routes

| Route | Component | Purpose |
| --- | --- | --- |
| `/` | `MarketplacePage` | Vendor ad carousel, stores carousel, search results, 4 view modes (`6×5` grid) |
| `/s/:slug` | `StorefrontPage` | Store cover banner, profile, and active products |
| `/cart` | `CartPage` | Persistent multi-store cart, sticky summary, idempotent checkout |
| `/orders` | `OrdersPage` | Buyer order history |
| `/orders/:id` | `OrderStatusPage` | Countdown timer, status tracker, mock Pay/Fail/Replay controls |
| `/login` | `LoginPage` | Email/password login + Sign in with Google |
| `/register` | `RegisterPage` | Account signup (buyer/vendor) + Google option |
| `/verify-email` | `VerifyEmailPage` | OTP email verification + resend countdown |
| `/forgot-password` | `ForgotPasswordPage` | Two-step OTP password reset |
| `/vendor` | `VendorDashboardPage` | Store onboarding, bento analytics, catalog CRUD, order fulfillment |
| `/vendor/billing` | `VendorBillingPage` | Offline store POS billing, printable receipts, bill history & CSV export |
| `/admin` | `AdminDashboardPage` | Platform stats, store approvals, orders/refunds, product & user moderation |

---

## Prerequisites

- **Node.js LTS** (20.19+ or 22.12+; tested on Node 24)
- **MongoDB replica set** — [MongoDB Atlas](https://www.mongodb.com/atlas) free tier (M0) works out of the box and supports multi-document transactions. *(Note: standalone local `mongod` does not support transactions.)*
- **[Code0 VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** (with a Frigga account and a supported coding agent CLI)

---

## Setup & Running Locally

```bash
# 1. Clone the repository
git clone https://github.com/chinmoykk3/Kiri.git
cd Kiri

# 2. Install root tooling (ESLint + Prettier)
npm install

# 3. Configure and start the server
cd server
npm install
cp .env.example .env
# Edit server/.env: add your MongoDB URI (include /kiri before ?) and random secrets

# Seed the admin account (admin@kiri.local; defaults to ChangeMe123! in dev only)
npm run seed

# Optional: populate demo catalog (idempotent — safe to re-run)
npm run seed:vendors   # seeds Shop 3–20 with avatars, banners & 20 photographed items each
npm run seed:items     # tops up all existing stores (1–20) to 30 products each (600 total)

# Start API server on http://localhost:5000
npm run dev
```

In a second terminal:

```bash
# 4. Configure and start the React client
cd client
npm install
cp .env.example .env
# Optional: set VITE_GOOGLE_CLIENT_ID to enable the live Google Sign-In button

# Start Vite dev server on http://localhost:5173
npm run dev
```

> **Note on local proxy:** `client/vite.config.js` proxies `/api/*` requests directly to `http://localhost:5000`, so cookies work on `localhost:5173` without cross-origin issues.

### Seed Scripts Summary

| Command (from `server/`) | What it does |
| --- | --- |
| `npm run seed` | Creates the admin account (`ADMIN_EMAIL` / default `admin@kiri.local`). Requires `ADMIN_PASSWORD` when `NODE_ENV=production`. |
| `npm run seed:vendors` | Idempotently seeds `Shop 3`–`Shop 20` (`shop3@kiri.local`–`shop20@kiri.local`) with built-in SVG avatars, cover/ad banners, and 20 photographed products each using verified URLs from `server/src/data/seedPhotos.json`. |
| `npm run seed:items` | Idempotently tops up all approved/existing stores to 30 products per store (600 products across 20 stores). |

---

## Environment Variables

### Server (`server/.env`)

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb+srv://.../<cluster>/kiri?retryWrites=true&w=majority` | MongoDB replica-set connection string (include `/kiri` before `?`) |
| `JWT_SECRET` | *(long random string)* | Signing secret for `kiri_token` session JWTs |
| `WEBHOOK_SECRET` | *(long random string)* | HMAC-SHA256 secret for `/api/webhooks/payment` |
| `PAYMENTS_MODE` | `mock` | Enables `/api/mock-gateway/*` routes (`404` otherwise) |
| `RESERVATION_MINUTES` | `10` | Checkout hold duration (set `1` for quick expiry demos) |
| `PORT` | `5000` | Express server port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin |
| `NODE_ENV` | `development` | `development`, `test`, or `production` (sets `Secure` cookie flag) |
| `EMAIL_MODE` | `mock` \| `smtp` | `smtp` sends real OTP emails; `mock` logs OTPs to the server console |
| `SMTP_HOST` | `smtp.gmail.com` | SMTP server host |
| `SMTP_PORT` | `465` | SMTP server port |
| `SMTP_SECURE` | `true` | Enable SSL/TLS (`true` for port `465`) |
| `SMTP_USER` | `you@gmail.com` | Sender email address for OTP delivery |
| `SMTP_PASS` | *(16-char Gmail App Password)* | Gmail App Password (never commit or share) |
| `EMAIL_FROM` | `Kiri <you@gmail.com>` | Optional `From` header override |
| `GOOGLE_CLIENT_ID` | *(OAuth Web Client ID)* | Enables server-side verification on `POST /api/auth/google` |
| `ADMIN_EMAIL` / `ADMIN_NAME` / `ADMIN_PASSWORD` | *(optional overrides)* | Used by `npm run seed` (`ADMIN_PASSWORD` required in production) |

### Client (`client/.env`)

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | `<id>.apps.googleusercontent.com` | Public Google OAuth Web Client ID rendered by `GoogleSignInButton` |

---

## Google Sign-In Setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create/select a project and configure the **OAuth consent screen**.
2. Create an **OAuth 2.0 Client ID** of type **Web application** and add your **Authorized JavaScript origins**:
   - `http://localhost:5173`
   - `https://<your-vercel-domain>.vercel.app`
3. Copy the Client ID into both `GOOGLE_CLIENT_ID` (`server/.env` / Vercel) and `VITE_GOOGLE_CLIENT_ID` (`client/.env` / Vercel), then restart/redeploy. *(No client secret is needed because GIS uses ID tokens verified by `google-auth-library`.)*

---

## Deploy on Vercel (Vercel Services)

Kiri deploys as a single **Vercel Services** project defined in [vercel.json](vercel.json) with two independently built services on one domain:

- `client` (`client/`, Vite React SPA) — routed at `/(.*)`
- `server` (`server/`, Express API, entrypoint `src/app.js`) — routed at `/api/(.*)`

Because both share one domain, `httpOnly` auth cookies work natively with relative `/api/*` calls—no cross-domain cookie hacks or service bindings required.

1. Push the repository to GitHub (`origin`).
2. Import the repository in Vercel—it auto-detects [vercel.json](vercel.json).
3. Add all server variables (`MONGODB_URI` with `/kiri` before `?`, `JWT_SECRET`, `WEBHOOK_SECRET`, `PAYMENTS_MODE=mock`, `RESERVATION_MINUTES=10`, `CLIENT_URL=https://<your-domain>.vercel.app`, `EMAIL_MODE`, `SMTP_*`, `GOOGLE_CLIENT_ID`) **and** `VITE_GOOGLE_CLIENT_ID` in **Settings → Environment Variables**.
4. In **MongoDB Atlas → Network Access**, allow Vercel serverless egress (`0.0.0.0/0` is standard for dynamic serverless IPs; keep a strong DB password).
5. Seed the admin account (and optionally vendors/items) against the same `MONGODB_URI`, then **redeploy** whenever env vars change.
6. To test both services together locally, run `vercel dev` from the repository root.

> **Serverless note:** `server/src/app.js` caches the Mongoose connection promise across warm invocations. The 30-second `setInterval` expiry job in `server/src/server.js` runs only on long-running Node hosts and does not execute between Vercel serverless invocations.

---

## Performance Optimizations

Both backend queries and client fetching were profiled and tuned against a 20-store / 600-product Atlas dataset:

- **Lean MongoDB projections:** `listApprovedStores()` omits heavy cover `bannerUrl` fields; `listPublicProducts()` selects only explicit product fields and minimal store metadata (`_id name slug avatarUrl`).
- **Compound indexes:** Added `{ storeId: 1, active: 1, createdAt: -1 }`, `{ active: 1, createdAt: -1 }`, and `{ status: 1, name: 1 }` for fast sorted catalog queries.
- **HTTP caching headers:** Public catalog endpoints return `Cache-Control` with `max-age`, `s-maxage`, and `stale-while-revalidate`.
- **Browser caching & request deduplication (`client/src/api/client.js`):** `cachedGet` combines an in-memory `Map`, `sessionStorage` persistence, and in-flight promise deduplication; non-auth mutations automatically invalidate `/api/stores` and `/api/products`.
- **Parallel data loading:** Marketplace splits store and product fetches independently; Vendor Dashboard loads store, products, orders, and stats concurrently via `Promise.allSettled`.

| Endpoint (live local benchmark) | Before | After |
| --- | --- | --- |
| `GET /api/products?page=1&limit=30` | `2,902 ms` | **`148 ms`** (~20× faster, `13.2 KB`) |
| `GET /api/stores` | `>10,000 ms` timeout (`944.8 KB`) | **`943 ms`** (`475.2 KB`) |

---

## Testing & Code Quality

```bash
# Root: lint and formatting checks
npm run lint
npm run format:check

# Client: production bundle verification
cd client && npm run build

# Server: full integration test suite (offline via mongodb-memory-server replica set)
cd server && npm test
```

**Test suite summary — 10 files / 45 passing tests** (covering all 21 scenarios tracked in [plan.md](plan.md) plus offline billing):

| Test File | Tests | Focus |
| --- | --- | --- |
| `tests/health.test.js` | 2 | Health check & unknown route `404` handling |
| `tests/auth.test.js` | 8 | Register, `admin` self-assign block, login, cookies, `/me`, logout, roles |
| `tests/otp.test.js` | 3 | Email OTP verification, cooldown, password reset flow |
| `tests/googleAuth.test.js` | 3 | Google ID token verification, account linking, admin block |
| `tests/catalog.test.js` | 5 | Store approval visibility, search, pagination, cross-vendor `404`, stock guard |
| `tests/checkout.test.js` | 8 | Atomic stock lock (10 parallel buyers vs stock 1), idempotency replay/mismatch, concurrent same-key race, uppercase ObjectId replay |
| `tests/webhook.test.js` | 6 | HMAC verification, `paid`/`failed`, duplicate `eventId` no-op, late success → `refund_required`, late failure no-op |
| `tests/dashboard.test.js` | 2 | Vendor multi-store line-item isolation, ship guard, stats aggregations |
| `tests/adminModeration.test.js` | 3 | Admin user/product deletion safety guards & manual refund transition |
| `tests/billing.test.js` | 5 | Offline POS bill tax/discount/change, reserved-stock guard, idempotency, void & restock, cross-vendor isolation |

---

## Demo Script (3 Minutes)

1. Sign in as **admin** and approve a pending store in `/admin`.
2. Sign in as the **vendor** in `/vendor` and add a product with **stock = 1** (upload a photo or paste a URL).
3. Check out the same item simultaneously as **two buyers** — exactly one succeeds (`201`) and the other receives `409 OUT_OF_STOCK`.
4. Open `/orders/:id` as the winning buyer and click **Pay** — stock deducts, order becomes `paid`, and the vendor bento dashboard updates.
5. Click **Send webhook again** — `eventId` deduplication returns `200` with no duplicate side effects.

---

## Screenshots & Demo

Live deployment: **[https://kiri-pi.vercel.app](https://kiri-pi.vercel.app)**

### Marketplace & Storefronts

**Marketplace (`/`)** — Header search, featured vendor banner carousel, approved stores carousel, 4 view modes (`Grid` / `Compact` / `List` / `Table`), and product grid.

![Kiri Marketplace](docs/screenshots/01-marketplace.jpg)

**Storefront (`/s/kiri-electronics`)** — Store cover banner hero, `@handle`, and 30 products in a 6-column responsive grid with INR pricing and live stock availability.

![Kiri Storefront](docs/screenshots/02-storefront.jpg)

### Cart, Checkout & Idempotent Webhooks

**Cart (`/cart`)** — Items grouped by stall with sticky INR order summary and 10-minute stock reservation note.

![Kiri Cart](docs/screenshots/03-cart.jpg)

**Order Status — Pending (`/orders/:id`)** — Live hold countdown (`10:18`) and mock payment gateway panel (`Pay`, `Fail`, `Send webhook twice`, `Refresh status`).

![Order Pending](docs/screenshots/04-order-pending.jpg)

**Order Status — Failed** — Simulated `payment.failed` HMAC-SHA256 webhook transition releasing held stock.

![Order Failed](docs/screenshots/05-order-failed.jpg)

**Order Status — Late Success (`refund_required`) & Duplicate Replay** — Late `payment.succeeded` flagged safely as `refund_required` without re-deducting stock, plus replayed webhook verified as `outcome: duplicate, duplicate: true`.

![Order Refund Required and Webhook Replay](docs/screenshots/06-order-refund-replay.jpg)

**Buyer Orders History (`/orders`)** — Full checkout and hold history showing `PAID` and `REFUND REQUIRED` states.

![Buyer Orders](docs/screenshots/07-orders.jpg)

### Vendor & Admin Dashboards

**Vendor Dashboard (`/vendor`)** — Editorial Tech Wrapped bento metrics (`Revenue`, `Orders`, `Units Sold`, `Low Stock`, `Held Now`), product revenue breakdown, and 364-day daily orders heatmap.

![Vendor Dashboard](docs/screenshots/08-vendor-dashboard.jpg)

**Offline Store Billing / POS (`/vendor/billing`)** — Walk-in billing terminal showing today/total offline sales, Cash/UPI/Card split, searchable in-stock product grid, custom item option, and sticky dark register panel with discount, GST, payment method, and change calculator.

![Offline Store Billing POS](docs/screenshots/13-vendor-pos-billing.jpg)

**Admin Dashboard (`/admin`)** — Platform KPIs, `Revenue by Store` segment bar, `1 refund due` indicator, and searchable/filterable Store Approvals table.

![Admin Dashboard](docs/screenshots/09-admin-dashboard.jpg)

### Authentication & Email OTP

| Sign In (with Google) | Create Account (with Google) | Forgot Password (Email OTP) |
| --- | --- | --- |
| ![Login](docs/screenshots/10-login.jpg) | ![Register](docs/screenshots/12-register.jpg) | ![Forgot Password](docs/screenshots/11-forgot-password.jpg) |

---

## Known Limitations & Mocked Scope

- **Payments are simulated:** No real money moves; `PAYMENTS_MODE=mock` drives `/api/mock-gateway/*`.
- **Manual refunds:** `refund_required` orders (e.g., late payment success after expiry) are flagged and transitioned manually by an admin.
- **Image storage:** Store avatars use 30 built-in SVG files. Product and banner images accept external `http:`/`https:` URLs **or** client-side canvas-compressed raster uploads stored as base64 data URLs (max ~250 KB after compression / 350k chars)—there is no external object storage/CDN (e.g., S3/Cloudinary) yet. Base64 banners on a couple of manually edited stalls account for most of the remaining `GET /api/stores` payload.
- **Expiry scheduler on serverless:** The 30-second `setInterval` job releases expired holds on a single long-running Node host (with up to ~30s extra latency) and does not run continuously between Vercel serverless invocations.
- **E-commerce scope:** Shipping rate calculation, online-order GST invoicing, and vendor payouts are intentionally out of scope. *(Offline walk-in POS bills support optional GST rates and printable receipts.)*
- **Security audit:** Run `npm audit` in `server/` and review advisories before deploying for real commercial traffic.
- **Google OAuth consent screen:** External users require the Google Cloud OAuth consent screen to be published (while in testing mode, only listed test users can sign in).

---

## Code0 Development Log

### AI Development Experience

I used the **Code0 VS Code extension (`frigga.code0`)** as an interactive engineering reviewer and debugging partner throughout development—not to blindly copy code, but to trace request lifecycles, pressure-test concurrency edge cases, spot missing test coverage, confirm root causes of real bugs, and audit accessibility. Every Code0 suggestion was independently verified by reading the referenced source files, reproducing or writing Vitest tests, and checking the running app in the browser before keeping any change.

Five specific tasks completed using Code0:

| # | Activity and prompt | How it helped | What I verified | Outcome |
| --- | --- | --- | --- | --- |
| 1 | **Understanding:** "Trace a login request from the React form to MongoDB and list every file and middleware it passes through." | CodeZero mapped the full path across client (`main.jsx` → `App.jsx` → `Layout.jsx` → `LoginPage.jsx` → `AuthContext.jsx` → `api/auth.js` → `api/client.js` → `vite.config.js` proxy) and server (`app.js` → `auth.routes.js` → `validate.js`/`auth.validator.js` → `auth.controller.js`/`asyncHandler.js` → `auth.service.js` → `user.model.js`), distinguishing global middleware (`cors`, `express.json()`, `cookieParser()`) from route-level `validate(loginSchema)`, startup DB setup (`server.js`/`db.js`), and error handling (`error.js`). | Cross-checked each listed file and middleware order: confirmed `requireAuth` is not on `POST /login`, `express.raw()` only matches `/api/webhooks`, and `auth.service.js` explicitly calls `.select('+passwordHash')` before `bcrypt.compare`. | Trace matched the actual implementation with no missing or hallucinated files; confirmed clear separation between layers and the separate mount-time `/api/auth/me` request. |
| 2 | **API & concurrency review:** "Review `server/src/services/checkout.service.js` and `server/src/services/payment.service.js` against `architecture.md` sections 5–7. Identify any edge cases or race conditions." | CodeZero flagged 3 real edge cases: (1) late `payment.succeeded` can transition an overdue `pending` order to `paid` before the 30s expiry job marks it `expired`; (2) `checkout.validator.js` accepts uppercase ObjectIds while `canonicalizeItems()` hashes raw strings without lowercasing, risking `409 IDEMPOTENCY_MISMATCH`; (3) store suspension can commit concurrently between checkout's snapshot read of `store.status` and commit. | Read `payment.service.js` lines 65–105, `checkout.service.js` lines 10–125, and `checkout.validator.js` lines 1–15 directly; updated replay test to send uppercase `productId`. | Confirmed all 3 findings (no overselling risk for #1 since stock stays held until expiry). Fixed #2 by lowercasing `productId` in both validator and `canonicalizeItems()`; documented #1/#3 trade-offs. |
| 3 | **Database integration & testing:** "Explain how `server/tests/checkout.test.js` tests 10 parallel buyers for stock 1, and suggest one extra edge-case test we missed." | CodeZero accurately explained how the test uses 10 distinct buyers/idempotency keys with `Promise.all`, verifies 1× `201` + 9× `409 OUT_OF_STOCK` and 1 order/reservation, and suggested testing two *concurrent* requests from the same buyer sharing one `Idempotency-Key` (exercising the unique-index race path). | Added the concurrent same-buyer same-key test to `server/tests/checkout.test.js` and ran `cd server && npm test` (31/31 passing at that milestone; suite now has 45/45 passing tests across 10 files). | Confirmed and closed the concurrent-idempotency test gap (`[200, 201]`, same order ID, `reserved === 1`). |
| 4 | **Debugging (real bug):** "Why did `POST /api/checkout` return 400 `Invalid request data.` when the cart had valid items and `client/src/api/client.js` spread `...options` after `headers`? Explain the exact root cause." | CodeZero identified the shallow object-spread overwrite: passing `{ headers: { 'Idempotency-Key': ... } }` replaced the default `headers` object, dropping `Content-Type: application/json`, so `express.json()` left `req.body` unparsed and Zod rejected before checkout logic ran. It also verified the current file already fixes this. | Inspected `client/src/api/client.js` (commit `7aa79f7`), confirmed `const { headers, ...rest } = options` now preserves `Content-Type: application/json`, and re-tested checkout from `/cart` in the browser plus `vite build`. | Root cause confirmed and resolved; `POST /api/checkout` now parses JSON with `Idempotency-Key` intact and creates orders properly. |
| 5 | **Component & accessibility review:** "Review `client/src/components/charts/Heatmap.jsx` against `design.md` for mobile 375px layout, color levels, and accessibility. Suggest or apply one small improvement." | CodeZero verified the horizontal scroll (`min-width: 780px`) and 5 exact `design.md` color levels, and caught an ARIA flaw: `role="img"` on the grid flattens the container so screen readers ignore individual cell `aria-label`s. | Checked `Heatmap.jsx` and `global.css` directly; implemented CodeZero's fix (`aria-hidden="true"` on the visual grid + visually hidden `.sr-only` list of active date/count labels), then ran `lint`, `format:check`, and `vite build`. | Heatmap now stays responsive on `375px` mobile while exposing readable date/order counts to assistive technology. |

---

## Additional Documentation

- [architecture.md](architecture.md) — system diagram, folder layers, schema, inventory lock, order lifecycle, security
- [design.md](design.md) — design tokens, typography, Editorial Tech Wrapped bento layout, components, accessibility
- [plan.md](plan.md) — scope, build phases, and all 21 passing test cases
- [brain.md](brain.md) — project pitch, invariants, trade-offs, and likely reviewer questions
