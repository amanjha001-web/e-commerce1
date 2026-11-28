# 09 – Observations (not changed) & Changelog

## A. Changes made earlier in this conversation (code, before documentation)

| Date | File | Change | Reason |
|------|------|--------|--------|
| 2026-11-28 | `server/src/config/security.js` | `apiRateLimiter` now uses `env.RATE_LIMIT_WINDOW_MS` / `env.RATE_LIMIT_MAX_REQUESTS` instead of hard-coded 15 min / 100 | Hard-coded limit ignored `.env` and caused HTTP 429 on `/coupons`. |
| 2026-11-28 | `server/src/app.js` | Added `app.set('trust proxy', 1)` | Behind Render all users shared the proxy IP for rate limiting. |
| 2026-11-28 | `client/src/pages/customer/Home.jsx` | Split the mount `useEffect` so categories + featured coupon load once, and banners load in their own effect keyed on "store already has banners" | Effect depended on `[banners]` and re-fetched coupons repeatedly → 429. |

No code was changed while writing these docs; only the `docs/` folder was created.

## B. Console messages investigated (no app change needed)

- `localhost:<port>/<digits>.png ERR_CONNECTION_REFUSED`, `Mixed Content … local network request`: not present anywhere in `client/` or `server/` (searched). Images are Cloudinary HTTPS URLs; most likely injected by a browser extension / third-party script. Verify in Incognito and inspect the request *Initiator* in DevTools; also check the DB for stray `localhost` strings.
- `Refused to get unsafe header "x-rtb-fingerprint-id" / "request-id"`, `Permissions policy violation: accelerometer`, `devicemotion/deviceorientation`: emitted by Razorpay's checkout/fingerprint scripts (`v2-entry.modern.js`, `bundle.min.js`), not app code.
- `Tracking Prevention blocked access to storage`: Edge privacy feature blocking third-party storage; does not affect the signature-based payment flow.

## C. Code observations (for your awareness – nothing was modified)

1. **Scheduled jobs are never started.** `jobs/index.js` exports `runScheduledJobs`, but no code calls it (no cron/`setInterval`). Expired-order cleanup, abandoned-cart notifications and payout review therefore do not run automatically.
2. **Webhook vs verify difference.** `verifyPayment` accrues vendor earnings (once); the `payment.captured` webhook marks the order paid but does not call `accrueVendorEarningsForOrder`. If the webhook wins the race, earnings may not be credited.
3. **Commission is hard-coded at 10%** in `utils/orderPayment.utils.js`, while `Vendor.commissionRate` (default 10) exists in the model.
4. **Secret fallbacks in `config/env.js`:** development defaults exist for `JWT_SECRET`, cookie secret and initial admin credentials. In production always set real values via environment variables.
5. **Razorpay key fallback** `rzp_test_placeholder` in `payment.service.js` / `Checkout.jsx` is used only if keys are unset.
6. **Dual field names for legacy compatibility:** many queries use `$or: [{ userId }, { user }]` (e.g. Cart, Order, Address), and coupons accept alternate field names (`startDate/startsAt`, `expiryDate/expiresAt`, `usageLimit/maxUses`). The coupon validator also derives a discount from digits in the code (e.g. `SAVE15`) if the stored amount is 0.
7. **Stock changes are not transactional.** Order creation, cancel and expiry update `Product`, `Inventory` and `StockMovement` in separate operations (no Mongo session); `StockMovement.previousStock/newStock` are written as 0.
8. **`RefundRequests.jsx`** (admin orders component) is only a thin wrapper that renders `pages/admin/Refunds`. `server/src/events/index.js` defines an EventEmitter wired to notification/email services.
9. **No `vercel.json`** in the repo – SPA rewrites must be configured in Vercel if deep links return 404.
10. **`.env` files exist in the repo folders** (`client/.env`, `server/.env`). Ensure they are git-ignored (both folders contain `.gitignore`) and never share their contents.
