# 07 – Setup, Environment & Deployment

## 1. Prerequisites

Node.js ≥ 18 (20 LTS recommended), npm, a MongoDB database, (optional) Redis, Cloudinary account, Razorpay account (test keys fine), SMTP credentials, Google OAuth client id.

## 2. Install & run locally

```bash
# Backend
cd server
npm install
cp .env.example .env     # then fill values
npm run seed             # optional: seed database
npm run dev              # nodemon, http://localhost:5000/api/v1

# Frontend
cd client
npm install
# create client/.env with VITE_API_BASE_URL=http://localhost:5000/api/v1
npm run dev              # Vite dev server, http://localhost:5173
```

## 3. Scripts

| Where | Script | Purpose |
|-------|--------|---------|
| server | `npm start` | `node src/index.js` |
| server | `npm run dev` | nodemon |
| server | `npm test` / `test:unit` / `test:integration` | Vitest |
| server | `npm run seed` | `scripts/seed.js` → `database/seeders` |
| server | `npm run check` | `scripts/check.js` |
| client | `npm run dev` / `build` / `preview` / `lint` | Vite + ESLint |

## 4. Server environment variables (names only – never commit values)

| Group | Variables |
|-------|-----------|
| App | `NODE_ENV`, `PORT` (default 5000), `API_PREFIX` (default `/api/v1`), `APP_NAME` |
| CORS / URLs | `CORS_ORIGIN`, `ALLOWED_ORIGINS`, `CLIENT_URL`, `FRONTEND_URL` – **must contain the Vercel production URL in production** |
| Database | `MONGODB_URI`, `MONGODB_DB_NAME` |
| Redis | `REDIS_URL`, `REDIS_ENABLED` (`true` to enable) |
| JWT / cookies | `JWT_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN` (15m), `JWT_REFRESH_EXPIRES_IN` (7d), `JWT_EXPIRES_IN`, `COOKIE_SECRET`, `COOKIE_DOMAIN`, `COOKIE_SAME_SITE`, `COOKIE_SECURE` |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Mail | `MAIL_SERVICE`, `MAIL_HOST`/`SMTP_HOST`, `MAIL_PORT`/`SMTP_PORT`, `SMTP_SECURE`, `MAIL_USER`/`SMTP_USER`, `MAIL_PASS`/`SMTP_PASS`, `EMAIL_FROM` |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Rate limit | `RATE_LIMIT_WINDOW_MS` (default 900000), `RATE_LIMIT_MAX_REQUESTS` (default 1000) |
| Initial admin | `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `INITIAL_ADMIN_NAME` |

Client: `VITE_API_BASE_URL`, optional `VITE_RAZORPAY_KEY_ID`.

> Environment variables set in `.env` locally are **not** automatically present on Render/Vercel – configure them in each dashboard.

## 5. Production deployment

**Render (backend)** – Build: `npm install`; Start: `npm start`; set all env vars above with `NODE_ENV=production`; make sure `CORS_ORIGIN`/`ALLOWED_ORIGINS`/`CLIENT_URL`/`FRONTEND_URL` include the Vercel domain; set `RATE_LIMIT_MAX_REQUESTS` as desired. Configure the Razorpay webhook URL to `https://<render-host>/api/v1/webhooks/razorpay` with `RAZORPAY_WEBHOOK_SECRET`. Free Render instances cold-start slowly.

**Vercel (frontend)** – Root `client`, framework Vite, build `npm run build`, output `dist`; env `VITE_API_BASE_URL=https://<render-host>/api/v1`. Add an SPA rewrite to `index.html` if deep links 404 (no `vercel.json` exists in the repo).

**Cross-site cookies** – Frontend (Vercel) and API (Render) are different sites, so the refresh cookie uses `Secure; SameSite=None` automatically for HTTPS cross-origin requests (`token.utils.js`), and Axios sends `withCredentials: true`.

## 6. Health checks

`GET /api/v1/health` and `/api/v1/health/ready`; `GET /` returns the API welcome JSON.

## 7. Tests

`server/tests/unit`: cart, crypto, order, rbac. `server/tests/integration`: app, security, productionReadiness, auth/session isolation (`clientSessionIsolation`, `multiRoleSessionIsolation`), chat, notifications, support, orderTimeline, and admin/vendor suites (banners, categories, coupons, dashboard, payments, products, refunds, settings, support, users, vendorRequests, vendors, vendorDashboard, vendorEarnings, vendorInventory, vendorOrders, vendorProducts, vendorStoreProfile, vendorSupport, adminLegacyCompatibility). Run with `npm test` in `server/`.
