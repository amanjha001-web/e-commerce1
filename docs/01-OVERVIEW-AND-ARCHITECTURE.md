# 01 – Overview & Architecture

## 1. Technology stack

| Layer | Technology (from `package.json`) |
|-------|-----------------------------------|
| Frontend | React 19, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), Redux Toolkit + react-redux, react-router-dom 7, Axios, framer-motion, lucide-react, react-icons, react-hook-form, react-hot-toast, sonner, swiper |
| Backend | Node.js (ESM), Express 4, Mongoose 8 (MongoDB), Zod validation, Helmet, CORS, express-rate-limit, compression, morgan, winston, cookie-parser |
| Auth | JWT access + refresh tokens, bcryptjs, Google OAuth (`google-auth-library`), HTTP-only refresh cookies, DB-backed `AuthSession` |
| Payments | Razorpay (`razorpay` SDK + checkout.js on client), webhooks |
| Media | Cloudinary (multer memory storage → `upload_stream`) |
| Realtime | Socket.IO 4 (chat, notifications) |
| Cache | Redis via ioredis, with in-memory fallback (`REDIS_ENABLED`) |
| Email | Nodemailer (OTP, order confirmation, etc.) |
| Tests | Vitest + Supertest (`server/tests`) |

## 2. Architecture

The backend is a **modular monolith** with the layering:

```
Route  →  Middleware (auth / role / permission / validate / upload)  →  Controller  →  Service  →  Repository (some) / Model  →  MongoDB
```

```mermaid
flowchart LR
  B[Browser - React SPA on Vercel] -- Axios + Bearer token + X-Auth-Portal + cookies --> A[Express API on Render /api/v1]
  B -- Razorpay checkout.js --> RZP[Razorpay]
  RZP -- webhook x-razorpay-signature --> A
  A --> M[(MongoDB)]
  A --> C[Cloudinary images]
  A --> R[(Redis optional)]
  A --> E[SMTP email]
  A -- Socket.IO --> B
```

## 3. Roles and portals

Roles (`server/src/constants/roles.constant.js`): `super_admin`, `admin`, `vendor`, `user` (alias `customer`).

The app is split into three **portals**; each has its own session so one browser can be logged into several at once without mixing:

| Portal | Roles | Client URL prefix | Refresh cookie |
|--------|-------|-------------------|----------------|
| customer | user/customer | `/` | `ss_customer_rt` |
| vendor | vendor | `/vendor/*` | `ss_vendor_rt` |
| admin | admin, super_admin | `/admin/*` | `ss_admin_rt` |

Permissions are string constants (`manage:users`, `manage:own_products`, …) mapped per role in `permissions.constant.js` (`DEFAULT_ROLE_PERMISSIONS`).

## 4. Deployment topology

- **Frontend:** Vercel (HTTPS). Reads `VITE_API_BASE_URL` (currently the Render URL).
- **Backend:** Render. Listens on `PORT`, API prefix `/api/v1`. `app.set('trust proxy', 1)` is set so the real client IP is used (needed for rate limiting behind Render’s proxy).
- **Database:** MongoDB (Atlas or similar) via `MONGODB_URI`.
- **Images:** Cloudinary public HTTPS URLs stored in the DB.
- **Payments:** Razorpay (key id exposed to client by the create-payment-order API; secret stays on server).

## 5. Main feature areas

1. **Storefront:** home (banners, flash sale, trending, best sellers, new arrivals, categories, coupon promo), product list/search/details, categories, brands, vendors, reviews, wishlist, recently viewed.
2. **Cart & checkout:** server-priced cart, coupons, address book, order creation, Razorpay online payment (COD supported in model/flow).
3. **Orders:** timeline/status history, cancel, return, tracking, refunds.
4. **Vendor portal:** store profile, products/variants, inventory + stock movements, orders, earnings, payouts, reviews replies, coupons, support tickets, dashboard stats.
5. **Admin portal:** dashboard/analytics, users, vendors + vendor requests, products moderation, categories, brands, banners, orders, refunds, payments, coupons, reports, support, notifications, settings, permissions, audit logs, taxes, shipping zones.
6. **Cross-cutting:** chat (REST + Socket.IO), notifications, support tickets, activity log/audit log, system settings.
