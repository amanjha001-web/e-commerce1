# 02 – Backend (`server/`)

## 1. Entry points

| File | Role |
|------|------|
| `src/index.js` | Creates HTTP server, `initSocket`, connects MongoDB, `initRedis`, `createDatabaseIndexes`, listens on `PORT`; graceful shutdown on SIGINT/SIGTERM; skips start when `NODE_ENV=test`. |
| `src/app.js` | Express app: Helmet → CORS → morgan (not in test) → compression → `express.json` (10 MB, keeps `req.rawBody` for webhook signature) → urlencoded → cookie-parser (signed with `COOKIE_SECRET`) → **global `apiRateLimiter`** → `GET /` welcome → `env.API_PREFIX` routes → 404 handler → error handler. Sets `trust proxy = 1`. |

## 2. Folder map (`server/src`)

| Folder | Contents |
|--------|----------|
| `config/` | `env.js` (all env parsing/defaults), `database.js`, `redis.js` (cache with memory fallback), `cors.js`, `security.js` (Helmet + rate limiters), `socket.js`, `cloudinary.js`, `razorpay.js`, `mail.js`, `logger.js` |
| `constants/` | `roles`, `permissions`, `orderStatus`, `paymentStatus`, `productStatus`, `vendorStatus`, `refundStatus` |
| `routes/` | Role-wise routers: `common/`, `customer/`, `vendor/`, `admin/`, `superAdmin/` + `index.js` that mounts them (see §4) |
| `controllers/` | Thin HTTP handlers, same role folders |
| `services/` | Business logic, same role folders (see §6) |
| `repositories/` | `base.repository.js` + banner, brand, cart, category, coupon, inventory, order, payment, product, review, user, vendor repositories |
| `models/` | 36 Mongoose models (see `04-DATABASE-MODELS.md`) |
| `middlewares/` | `auth`, `role`, `permission`, `ownership`, `validate`, `upload`, `notFound`, `error` |
| `validators/` | Zod schemas: address, auth, banner, cart, coupon, order, payment, product, review |
| `integrations/` | `cloudinary/`, `email/` (client + templates), `google/`, `razorpay/` (client, utils, webhook) |
| `jobs/` | `abandonedCart.job.js`, `expiredOrder.job.js`, `payout.job.js`, `index.js` |
| `database/` | `connection.js`, `indexes.js`, `seeders/index.js` |
| `utils/` | `apiError`, `apiResponse`, `asyncHandler`, `crypto.utils`, `helpers`, `logger`, `orderPayment.utils`, `orderStatus.utils`, `supportTicket.utils`, `token.utils` |
| `events/` | `index.js` (EventEmitter wired to notification and email services) |
| `../scripts/` | `seed.js` (run seeders), `check.js` (project sanity check) |
| `../tests/` | `unit/` (cart, crypto, order, rbac), `integration/` (≈30 suites), `fixtures/mockData.js` |

## 3. Security & middleware

- **Helmet** (`config/security.js`): CSP only in production; `crossOriginEmbedderPolicy: false`.
- **Rate limiting:** `apiRateLimiter` – window `RATE_LIMIT_WINDOW_MS`, max `RATE_LIMIT_MAX_REQUESTS` (defaults 15 min / 1000), applied to everything; `authRateLimiter` – 20 requests / 15 min on `/auth/login` and `/auth/forgot-password`.
- **CORS** (`config/cors.js`): allows no-origin requests, origins in `ALLOWED_ORIGINS` / `CLIENT_URL` / `FRONTEND_URL`, or any origin when `NODE_ENV=development`; `credentials: true`; allowed headers include `Authorization` and `X-Auth-Portal`.
- **`auth.middleware.js`:** `authenticate` (Bearer header or `accessToken` cookie → `verifyAccessContext`) and `optionalAuthenticate`. `verifyAccessContext` loads the user, rejects deactivated users, checks that the **token portal matches the user's role portal**, optionally enforces the `X-Auth-Portal` header, and validates the `AuthSession` (not revoked/expired).
- **`role.middleware.js`:** `requireCustomer`, `requireVendor`, admin/super-admin guards.
- **`permission.middleware.js`:** `requirePermission(...)`.
- **`ownership.middleware.js`:** `checkVendorProductOwnership`, `checkOrderOwnership`.
- **`validate.middleware.js`:** Zod `validate({ body, query, params })`.
- **`upload.middleware.js`:** multer **memory storage**, images only, 5 MB max.
- **Errors:** `ApiError` (static helpers `badRequest`, `unauthorized`, `forbidden`, `notFound`, …), `ApiResponse.success(...)`, `asyncHandler`, central `errorHandler`.

## 4. Route mounting (`routes/index.js`)

Role-based routers: `/common`, `/customer`, `/vendor`, `/admin`, `/super-admin` (also `/superAdmin`).

Root aliases (what the frontend actually calls): `/auth`, `/users` (customer profile), `/products`, `/categories`, `/brands`, `/banners`, `/coupons`, `/cart`, `/wishlist`, `/orders`, `/payments`, `/reviews`, `/addresses`, `/chat`, `/notifications`, `/support`, `/activity`, `/webhooks`, `/health`, `/settings` (public settings), `/vendor-requests`, `/vendors` (public listing + vendor dashboard aliases).

`routes/admin/index.js` mounts: dashboard, users, vendors, vendor-requests, products, categories, brands, orders, coupons, payments, refunds, inventory, reviews, banners, support (+ `support-tickets`), reports, notifications, audit-logs (+ `activity-logs`), vendor-payouts, settings, taxes, shipping-zones, and more – full list in `05-API-REFERENCE.md`.

`routes/vendor/index.js` mounts: `/dashboard`, `/stats`, `/sales`, profile, store, products, variants, inventory, orders, earnings, payouts, reviews, requests, coupons, support.

## 5. Integrations

| Integration | Files | Notes |
|-------------|-------|-------|
| Razorpay | `integrations/razorpay/razorpay.client.js` (`createRazorpayOrder`), `razorpay.utils.js` (`verifyPaymentSignature`, `verifyWebhookSignature`), `razorpay.webhook.js` (`payment.captured`, `payment.failed`) | Amount/receipt/notes are passed when creating order; signature is HMAC-verified server-side. |
| Cloudinary | `config/cloudinary.js`, `integrations/cloudinary/cloudinary.client.js` | `upload_stream` from memory buffer; `destroy(publicId)` on delete. Stored as `{ url, publicId }`. |
| Email | `integrations/email/email.client.js`, `email.templates.js` | OTP/verification, reset password, order confirmation. |
| Google | `integrations/google/google.client.js` | ID-token verification for `/auth/google`. |
| Redis | `config/redis.js` | `cache.get/set/del`; falls back to in-process Map when Redis is disabled/unreachable. |

## 6. Services (business logic) – by role folder

- **common:** auth, banner, brand, category, chat, coupon, notification, product, review
- **customer:** activity, address, cart, order, payment, profile, support, wishlist
- **vendor:** earnings, inventory, order, payout, product, profile, request, review, store, support, variants
- **admin:** auditLog, banner, category, coupon, dashboard, inventory, order, payment, product, refund, report, review, support, user, vendor, vendorRequest
- **superAdmin:** admin, auditLog, permission, role, setting (`SystemSetting` model lives here), shipping, tax

## 7. Real-time (Socket.IO – `config/socket.js`)

- Handshake auth: `auth.token` (or Authorization header) → JWT verified, user must be active, `AuthSession` must be valid.
- On connect the socket joins rooms `user:<id>` and `role:<role>`.
- Client events: `join_conversation`, `leave_conversation` (room `conversation:<id>`).
- `getIO()` returns a no-op stub if sockets are not initialised (so services never crash).

## 8. Background jobs (`jobs/`)

| Job | Behaviour |
|-----|-----------|
| `cleanupExpiredOrders` | Cancels orders still `pending` with `paymentStatus pending` older than **48 h**, restocks product/inventory, writes `StockMovement` (`CANCELLED_ORDER`). |
| `processAbandonedCarts` | Notifies users whose non-empty cart was not updated for **24 h**. |
| `processPendingPayouts` | Reviews `VendorPayout` documents in `PENDING`. |
| `runScheduledJobs()` | Runs the three with `Promise.allSettled`. |

> Note: in the current code `runScheduledJobs` is exported but **not invoked anywhere** (no scheduler/cron). See `09-OBSERVATIONS-AND-CHANGELOG.md`.

## 9. Database bootstrap

`config/database.js` connects using `MONGODB_URI` (+ `MONGODB_DB_NAME`); `database/indexes.js` creates indexes at start; `database/seeders/index.js` seeds data via `npm run seed`. `INITIAL_ADMIN_*` env vars define the first admin account.

## 10. Response/Error conventions

Success: `ApiResponse.success(res, data, message)` → `{ success: true, message, data, ... }`.
Errors (e.g. rate limit): `{ success: false, statusCode, message }`. Clients read lists from `res.data.<name>` or `res.data` depending on endpoint (the frontend normalises both).
