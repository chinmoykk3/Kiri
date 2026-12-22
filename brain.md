# Kiri — Brain

Shared context for you and your coding agent. Read this first in each new session, and update **Status** at the end.

## Explain it in 30 seconds
"Kiri is a marketplace where many sellers each have their own shop page. When you check out, the items are held for 10 minutes. The payment service then tells my server the result through a signed webhook. If you pay, stock goes down. If not, the items go back on the shelf."

## Explain it with one analogy
Checkout is like a shopkeeper keeping an item behind the counter while you go to the ATM. Pay and it is yours. Take too long and it returns to the shelf.

## Rules that must never break
1. `0 ≤ reserved ≤ stock` (enforced atomically on both checkout and restock)
2. Prices and roles are decided by the server.
3. Vendors only see and change their own data.
4. A webhook with a bad signature changes nothing.
5. The same webhook twice has the same result as once.
6. Money is integer paise.

## Decisions

| Decision | Reason | Trade-off |
|---|---|---|
| Mock gateway | Easy to demo, no accounts | Not a real provider |
| Atomic conditional update | Prevents overselling and unsafe restocks | Needs care with multiple items |
| Transaction for the whole cart | All or nothing | Needs a replica set |
| Expiry job, not TTL index | Must release stock | Up to 30s late |
| One order, many stores | One checkout for the buyer | Vendor views must filter items |
| Late payment → `refund_required` | Simple and never oversells | Refund is manual |

## Likely questions

**What if two people buy the last item?**
The database checks and reserves in one step, so only one request matches.

**Why not check stock in JavaScript first?**
Another request can change stock between the check and the save.

**What if the webhook arrives twice?**
Its event ID is unique in the database, so the second one is ignored.

**Why the raw request body?**
The signature covers the exact bytes. Re-creating the JSON can change them.

**Why not trust the "payment successful" page?**
Anyone can open a URL. Only the signed webhook changes an order.

**What would you add next?**
A real provider in test mode, refunds, image uploads and vendor payouts.

## Glossary
- **Reservation:** stock held for an unpaid order
- **Webhook:** a server-to-server message about an event
- **Idempotent:** safe to repeat
- **Storefront:** a vendor's public page, `/s/:slug`

## Instructions for the coding agent
- Follow `architecture.md` for layers and `design.md` for UI.
- Work on one phase from `plan.md` at a time.
- Show the plan before editing many files.
- Add or update a test for every business rule.
- Do not add libraries without saying why.

## Status
- Current phase: 1 (code written; auth tests waiting on `mongodb-memory-server` binary download)
- Last done: User model, register/login/logout/`me`, `requireAuth`/`requireRole`, Zod `validate`, central duplicate/CastError handling, idempotent `seed.js`, `tests/auth.test.js`, removed stray `kiri: file:..` npm 9 `--prefix` entries from `server/` and `client/`
- Open problems: stale lockfile `C:\Users\Asus\.cache\mongodb-binaries\8.2.6.lock` (from Dec 8, dead PID 28684) + partial `.downloading` zip blocks `mongodb-memory-server` download; `server/.env` still needs a live MongoDB replica set `MONGODB_URI`
