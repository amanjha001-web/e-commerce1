# 06 – Business Flows

## 1. Authentication & sessions

Endpoints: `/auth/register`, `/login` (rate-limited), `/logout`, `/refresh-token`, `/me`, `/sessions`, `/send-verification-otp`, `/verify-otp`, `/verify-email`, `/forgot-password` (rate-limited), `/reset-password/:token`, `/change-password`, `/google`, `/check-username/:username`, `/check-email/:email`.

1. Login verifies credentials and calls `issuePortalSessionTokens(user)`:
   - portal = role → `admin | vendor | customer`
   - creates random `sessionId`, `tokenFamily`, `jti`
   - **access token** payload `{ id, role, sid, portal }` (default 15 min)
   - **refresh token** payload adds `jti` (default 7 d); only its **hash** is stored in `AuthSession` (with user agent, IP, expiry)
2. The refresh token is set as an **HTTP-only cookie named per portal** (`ss_admin_rt` / `ss_vendor_rt` / `ss_customer_rt`). Cookie options: `secure` in production/HTTPS, `sameSite=none` for secure cross-origin (Vercel→Render), else `lax`; overridable via `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`.
3. Every API call carries `Authorization: Bearer` + `X-Auth-Portal`; the server rejects when the token portal ≠ the user's role portal or the header portal ≠ user portal, or when the session is revoked/expired.
4. On 401 the client calls `/auth/refresh-token` (single-flight) and retries.
5. `revokeAllUserSessions` marks all sessions revoked (password change/security events) and clears `User.refreshToken`.
6. Email verification: OTP / token flow via email; Google login via ID token.

## 2. Catalogue

- Product status lifecycle: `draft → pending_approval → published | rejected | archived`. Public listings only show `published` + `isActive` products. New vendor products default to `pending_approval` (admin moderation; `AUTO_APPROVE_PRODUCTS` setting exists).
- Flags drive home sections: `isFeatured`, `isTrending`, `isFlashSale`, `isBestSeller`, `isNewArrival` (endpoints `/products/flash-sale|trending|best-sellers|new-arrivals`).
- Images: `images: [{ url, publicId, isDefault }]` (Cloudinary). Variants live in `ProductVariant`. Text index on name/description/tags.
- Recently viewed: `RecentlyViewed` model, `/products/recently-viewed`.
- Reviews: `ProductReview` (status `pending|approved|rejected`, helpful votes, vendor reply).

## 3. Vendor onboarding

Customer submits a **vendor request** (`/vendor-requests`, `VendorRequest`) → admin reviews (approve / reject / under review / restore) → on approval a `Vendor` store is linked to the user (`User.vendorId`, role becomes vendor). Vendor statuses: `pending, under_review, approved, rejected, suspended`. Public `/vendors` lists `approved` + `isActive` stores.

## 4. Cart & coupons

- `Cart` per user. Prices are **re-read from the Product** on every recalculation (server authoritative).
- `applyCoupon` / `removeCoupon` / `validateCart` in `cart.service.js`; `recalculateCart` re-validates the coupon each time and clears it if no longer valid.
- Coupon validation (`coupon.service.validateCoupon`): active, within start/expiry dates, total usage cap, per-user cap (default 1) via `CouponUsage`, minimum purchase, `percentage` (with optional max discount) or `fixed`; discount never exceeds cart total.
- Public coupon listing (`GET /coupons`, `/coupons/public`) supports filters such as `scope` and `limit` (used by Home page promo banner).

## 5. Order creation (`customer/order.service.createOrder`)

1. Load cart (must be non-empty). Resolve shipping address from payload or saved `addressId`.
2. For each item: product must exist and be active; stock must cover quantity; vendor resolved from product; line total rounded to 2 decimals.
3. Charges: `shippingPrice = 0` if subtotal ≥ `SHIPPING_THRESHOLD` (default 999) else `DEFAULT_SHIPPING_FEE` (default 50); `taxPrice = (subtotal − discount) × DEFAULT_TAX_RATE%` (default 18); `totalAmount = subtotal − discount + shipping + tax`. Values come from `SystemSetting` when the DB is connected.
4. Order number `ORD-<timestamp>-<4 digits>`; status `pending`, payment `pending`; first `statusHistory` entry.
5. Stock decremented on `Product` and `Inventory`; a `StockMovement (OUT)` recorded per item.
6. Coupon usage recorded (`CouponUsage`, `Coupon.usageCount++`).
7. Cart emptied; confirmation email and in-app notifications to customer and vendors.

Order statuses: `pending, confirmed, processing, packed, shipped, out_for_delivery, delivered, cancelled, return_requested, return_approved, return_rejected, returned, refund_pending, refunded`.

**Cancel:** not allowed when `delivered`, `shipped` or already `cancelled`; restocks items and logs `CANCELLED_ORDER` movements.
**Return:** only for `delivered` orders → `return_requested`, creates `ReturnRequest`, notifies admins.
**Track:** returns status, tracking object, history, ETA.

## 6. Payments (Razorpay)

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  participant R as Razorpay
  C->>S: POST /orders (create order)
  C->>S: POST /payments (create payment order for orderId)
  S->>R: orders.create(amount, receipt, notes)
  S-->>C: keyId, razorpayOrderId, amount, currency, orderId, paymentId
  C->>R: Razorpay checkout (modal)
  R-->>C: razorpay_order_id, razorpay_payment_id, razorpay_signature
  C->>S: verify payment
  S->>S: HMAC signature check
  S->>S: Payment=success, Order=confirmed, isPaid, vendor earnings accrued
  R-->>S: webhook payment.captured / payment.failed (backup path)
```

Details (`customer/payment.service.js`):
- `createPaymentOrder`: order must belong to user and not be paid; creates Razorpay order for `order.totalAmount`; creates/updates the single `Payment` record (`status pending`, `razorpayOrderId`); links `order.paymentId`; returns the public key id (`RAZORPAY_KEY_ID`).
- `verifyPayment`: validates signature; **idempotent** (already-success payment returns early); sets payment `success/isVerified`, order `confirmed`/`isPaid`/`paidAt` with history entry; accrues vendor earnings **once**; sends a notification.
- Other methods: `getPaymentById`, `getOrderPayment`, `getPaymentStatus`, `retryPayment`, `requestRefund`.
- **Webhook** (`/webhooks`, `razorpay.webhook.js`): verifies `x-razorpay-signature` over `req.rawBody`; `payment.captured` marks payment+order paid (idempotent); `payment.failed` marks payment/order payment failed unless already successful.
- **COD:** `settleCodOrderOnDelivery` marks COD orders paid + creates a success payment + accrues vendor earnings when delivered.
- Payment statuses: `pending, processing, success, failed, refund_pending, refunded, partially_refunded, cancelled`; methods: `razorpay, cod, wallet, stripe`.

## 7. Vendor money

- On payment success, `accrueVendorEarningsForOrder` credits each item's vendor in `VendorEarnings`: platform commission **10%** of item revenue, net = revenue − commission; increments `totalRevenue`, `totalCommission`, `netEarnings`, `availableBalance`.
- Vendors request payouts (`POST /vendor/payouts`) → `VendorPayout` status `PENDING → PROCESSING → PAID | REJECTED | CANCELLED`; admins handle them (`/admin/vendor-payouts`).
- Vendor dashboards: `/vendor/dashboard|stats|sales`, earnings summary, inventory movements.

## 8. Refunds & returns

`Refund` and `ReturnRequest` models; customers view them via `/customer/refunds`, `/customer/returns` routers; admins process via `/admin/refunds` and admin payment/order services (`refund.service.js`). Order moves through `return_requested → return_approved/rejected → returned → refund_pending → refunded`.

## 9. Support tickets

Customers and vendors create tickets (`/support`, `/vendor/support`) with category (`order, payment, product, account, delivery, payout, general`), priority (`low…urgent`), message thread with attachments; close/reopen; admins reply, change status/priority, assign, add internal notes, view history.

## 10. Chat & notifications

- Chat: `Conversation` + `Message` models; REST under `/chat` (contacts, conversations, messages, read receipts, attachments via upload, unread count); real-time via Socket.IO rooms.
- Notifications: `Notification` model (types `order, payment, product, vendor, system, chat, promotion, general`); list, unread-count, mark read/all, delete, clear. Created by services for orders, payments, return requests, abandoned carts; admins notified via `notifyAdmins`.

## 11. Admin & super admin

- **Admin:** dashboard KPIs & analytics, users (status toggle), vendors & requests, product moderation, categories/brands (with image upload), banners (placements: `home_hero, home_middle, home_bottom, category_top, sidebar, product_page`; impressions/clicks tracked), coupons (+usage), orders, payments, refunds, inventory, reviews moderation, support, reports, audit/activity logs.
- **Super admin:** admins CRUD, roles, permissions, system settings (+ history), taxes, shipping zones, audit logs. Settings keys include store info, `SHIPPING_THRESHOLD`, `DEFAULT_SHIPPING_FEE`, `DEFAULT_TAX_RATE`, `MAINTENANCE_MODE`, `ALLOW_REGISTRATION`, `ALLOW_VENDOR_REGISTRATION`, `AUTO_APPROVE_VENDORS`, `AUTO_APPROVE_PRODUCTS`, notification alerts, security (`SESSION_TIMEOUT_MINUTES`, `MAX_LOGIN_ATTEMPTS`, `PASSWORD_MIN_LENGTH`, …) and theme colours.

## 12. Image upload flow

Browser → multipart (`image`, `logo`, `banner`, `avatar`, `file`) → `upload.single(...)` (memory, ≤5 MB, image mime only) → service uploads via Cloudinary `upload_stream` → stores `{ url, publicId }` (or `imageUrl`) on the document → API returns it → client renders via `Image` component. Deleting calls Cloudinary `destroy(publicId)`. No images are stored on the server disk and the server never builds image URLs from its own host.
