# ShopSphere – Multi-Role Authentication Session Isolation Report (`AUTH_SESSION_ISOLATION_REPORT.md`)

**Date:** 2026-11-22  
**Scope:** End-to-end audit, architecture upgrade, multi-portal session isolation, token security, RBAC hardening, and automated verification for **Admin**, **Vendor**, and **Customer** sessions on a shared browser origin.

---

## 1. Existing Authentication Architecture (Before Fix)

### Frontend
- **Redux State (`client/src/store/slices/authSlice.js`)**: Held a single global session object (`state.auth = { user, accessToken, isAuthenticated, ... }`) initialized directly from `localStorage.getItem("user")` and `localStorage.getItem("accessToken")`.
- **Storage**: Used shared un-namespaced keys `localStorage.accessToken`, `localStorage.refreshToken`, and `localStorage.user` across all routes.
- **Axios (`client/src/services/api.js`)**: Attached `localStorage.getItem("accessToken")` unconditionally to every outbound request. On any `401`, posted `localStorage.getItem("refreshToken")` to `/auth/refresh-token` without concurrency locking or portal scoping, and wiped all global `localStorage` auth keys on failure.
- **UI & Routes**: `ProtectedRoute.jsx`, `Navbar.jsx`, `AdminHeader.jsx`, `VendorHeader.jsx`, `useAuth.js`, and `usePermission.js` all read from the single global `state.auth` slice, and `ProtectedRoute.jsx` logged user/auth state to the browser console while redirecting any unauthenticated user to `/login`.

### Backend
- **Tokens & Cookies (`server/src/controllers/common/auth.controller.js`)**: Minted JWTs via `token.utils.js` and wrote one shared cookie named `refreshToken` for all roles without portal separation or matching `clearCookie` attributes.
- **Session Persistence (`server/src/models/User.model.js`, `server/src/services/common/auth.service.js`)**: Stored a single plaintext `user.refreshToken` string per `User` document with no session ID (`sid`) tracking, making per-session/per-tab revocation on logout impossible (`authenticate` was purely stateless on JWT expiry).
- **Middleware & Routes**: Admin (`/admin/*`), Super Admin (`/super-admin/*`), and Vendor (`/vendor/*`) enforced role guards (`requireAdmin`, `requireSuperAdmin`, `requireVendor`), while customer-exclusive routes (`/cart`, `/orders`, `/wishlist`, `/addresses`, `/payments`, `/refunds`, `/returns`, `/activity`, `/customer/*`) only enforced `authenticate` without `requireCustomer`. `/auth/logout` required `authenticate`, blocking logout when an access token had already expired.

---

## 2. Identified Problems

1. **Cross-Role Session Overwrite in `localStorage`**: Logging in as Vendor in Tab 2 overwrote `localStorage.accessToken`, `localStorage.refreshToken`, and `localStorage.user`, breaking Tab 1 (Admin or Customer) on refresh or next API call.
2. **Global Cookie Collision (`refreshToken`)**: Setting a single `refreshToken` cookie caused Admin, Vendor, and Customer logins on the same origin to overwrite each other's HttpOnly cookie; `/auth/refresh-token` gave `req.cookies?.refreshToken` priority over request bodies, risking wrong-account token rotation or reuse-detection lockouts.
3. **XSS Exposure of Refresh Tokens**: `refreshToken` was stored in browser `localStorage` and read back by `api.js` and `authSlice.js`.
4. **Concurrent 401 Race Condition**: Multiple parallel `401` responses triggered duplicate `/auth/refresh-token` calls instead of coalescing on one in-flight refresh promise.
5. **Global Logout Cascade**: Logging out of any single portal removed global `accessToken`, `refreshToken`, `user`, and cleared the single shared `refreshToken` cookie.
6. **Stale Access Token After Logout**: Because JWTs lacked a tracked server-side `sid`, an access token remained accepted by `authenticate` until its JWT `exp` elapsed.
7. **Incomplete Customer Backend Role Enforcement**: Customer routes lacked `requireCustomer`, allowing valid Admin/Vendor JWTs to invoke `/cart` or `/orders/my-orders` directly at the API layer even though frontend `ProtectedRoute` blocked them.
8. **Sensitive Data in Logs**: `ProtectedRoute.jsx` ran `console.log("PROTECTED ROUTE", ...)` and `error.middleware.js` logged unredacted `req.body` on 5xx errors.

---

## 3. Root Cause of Token / Session Collision

The root cause was **un-scoped singleton session storage at every layer**:
- **Browser storage**: A single `localStorage` key pair (`accessToken`, `refreshToken`, `user`) shared across all tabs and all roles.
- **HTTP cookies**: A single cookie (`refreshToken`) shared across all three portals (`admin`, `vendor`, `customer`).
- **Redux & Axios**: One flat `state.auth` object and one global token interceptor with no portal classification (`admin` vs `vendor` vs `customer`).
- **Database**: One plaintext `User.refreshToken` field without isolated `sessionId` (`sid`) and `portal` records.

---

## 4. Files Modified

### Backend
- `server/src/config/env.js` — Added `COOKIE_DOMAIN`, `COOKIE_SAME_SITE`, `COOKIE_SECURE` environment support.
- `server/src/config/cors.js` — Added `'X-Auth-Portal'` to `allowedHeaders`.
- `server/src/config/socket.js` — Added DB user active & `AuthSession` revocation verification on Socket.IO handshake when connected to DB.
- `server/src/models/index.js` — Exported `AuthSession`.
- `server/src/utils/token.utils.js` — Added `AUTH_PORTALS`, `REFRESH_COOKIE_NAMES`, `normalizePortal`, `roleToPortal`, `getRefreshCookieName`, `parseDurationToMs`, `getRefreshCookieOptions`, and `getClearRefreshCookieOptions`.
- `server/src/validators/auth.validator.js` — Added optional `portal` field on `registerSchema` and `loginSchema`.
- `server/src/services/common/auth.service.js` — Replaced single-string token storage with tracked `AuthSession` lifecycle (hashed refresh tokens, per-session rotation, per-session reuse detection, single-session `logout`, `getActiveSessions`, and bulk revocation on `resetPassword` / `changePassword`).
- `server/src/controllers/common/auth.controller.js` — Isolated portal cookie issuance (`ss_admin_rt`, `ss_vendor_rt`, `ss_customer_rt`), portal-aware `refreshToken` and `logout`, plus `getActiveSessions`.
- `server/src/routes/common/auth.routes.js` — Switched `/logout` to `optionalAuthenticate` (tolerates expired access tokens) and added `GET /auth/sessions`.
- `server/src/middlewares/auth.middleware.js` — Added `verifyAccessContext` verifying user active status, `decoded.portal` consistency, `X-Auth-Portal` header match, and non-revoked `AuthSession` (`sid`).
- `server/src/middlewares/permission.middleware.js` — Normalized `'customer'` -> `'user'` and merged populated `user.roles` custom permissions.
- `server/src/middlewares/error.middleware.js` — Redacted `password`, `token`, `secret`, `otp` fields from 5xx request body logs.
- `server/src/services/customer/profile.service.js` — Revoked active `AuthSession` records during `deactivateAccount` and `deleteAccount`.
- Customer route guards updated to `router.use(authenticate, requireCustomer)`:
  - `server/src/routes/customer/cart.routes.js`
  - `server/src/routes/customer/wishlist.routes.js`
  - `server/src/routes/customer/addresses.routes.js`
  - `server/src/routes/customer/orders.routes.js`
  - `server/src/routes/customer/payments.routes.js`
  - `server/src/routes/customer/refunds.routes.js`
  - `server/src/routes/customer/returns.routes.js`
  - `server/src/routes/customer/activity.routes.js`
  - `server/src/routes/customer/notifications.routes.js`
  - `server/src/routes/customer/support.routes.js`
  - `server/src/routes/customer/profile.routes.js`
  - `server/src/routes/customer/reviews.routes.js`
- `server/.env.example` — Documented optional cookie configuration variables (`COOKIE_DOMAIN`, `COOKIE_SAME_SITE`, `COOKIE_SECURE`).

### Frontend
- `client/src/services/api.js` — Replaced global `localStorage` token lookup with portal-resolved tokens (`admin`, `vendor`, `customer`), `X-Auth-Portal` header attachment, per-portal single-flight 401 refresh lock, stale-token fast-path retry, and isolated failure cleanup.
- `client/src/services/auth.service.js` — Added optional explicit `portal` scoping to `login`, `register`, `logout`, `refreshToken`, `getCurrentUser`, `getActiveSessions`, `changePassword`, and `googleLogin`.
- `client/src/store/slices/authSlice.js` — Replaced single `auth` state with isolated `sessions: { customer, vendor, admin }`, portal-aware `login`, `register`, `logout`, `getCurrentUser`, `restorePortalSession`, `syncPortalSession`, `clearPortalAuth`, and `updateUser`.
- `client/src/store/index.js` — Registered `api.js` auth sync handlers (`onPortalRefreshed`, `onPortalCleared`) cleanly without circular imports.
- `client/src/hooks/useAuth.js` — Added route/override portal detection and per-portal Redux state selection (`selectPortalSession`).
- `client/src/hooks/usePermission.js` — Switched from raw `state.auth.user` to `useAuth(portalOverride)` with `'customer'` normalization.
- `client/src/routes/ProtectedRoute.jsx` — Added portal-aware session hydration wait (`!hydrated && !isAuthenticated`), portal-specific login redirects (`/login?role=admin`, `/login?role=vendor`, `/login`), and removed auth `console.log`.
- `client/src/routes/AppRoutes.jsx` — Added `PortalAuthSynchronizer` to clear legacy `localStorage` auth keys, lazily verify/restore the active route's portal session, and synchronize `PORTAL_LOGOUT` / `PORTAL_LOGIN` strictly within the same portal across tabs.
- `client/src/components/admin/AdminHeader.jsx` — Bound directly to `useAuth('admin')`, fixed `subtitle`/`handleProfileClick` lint errors, and redirected Admin logout to `/login?role=admin`.
- `client/src/components/vendor/VendorHeader.jsx` — Bound directly to `useAuth('vendor')` and redirected Vendor logout to `/login?role=vendor`.
- `client/src/components/layout/Navbar.jsx` — Bound to route-scoped `portal` from `useAuth()`, cleared customer cart/wishlist ONLY when `portal === 'customer'` logs out, and navigated cleanly per portal.
- `client/src/pages/auth/Login.jsx` — Passed explicit `{ role: requestedRole, portal: requestedRole }`, read portal-scoped `useAuth(requestedRole)`, and removed debug `console.log`.

---

## 5. Files Created and Deleted

### Created
- `server/src/models/AuthSession.model.js` — Server-side session & hashed refresh token tracking model with TTL expiry.
- `client/src/utils/authSession.js` — Portal resolution (`resolveRequestPortal`, `getPortalFromPathname`), per-tab/per-portal `sessionStorage` helpers, legacy `localStorage` cleanup, and `BroadcastChannel` same-portal cross-tab event bus.
- `server/tests/integration/multiRoleSessionIsolation.test.js` — Integration suite verifying multi-portal concurrent cookies, rotation, reuse detection, independent logout, expired-token logout, production cross-origin cookie attributes, and strict 403 RBAC isolation.
- `server/tests/integration/clientSessionIsolation.test.js` — Frontend suite verifying `authSession.js`, Axios `api.js` per-portal single-flight 401 refresh + failure isolation, and Redux `authSlice` multi-portal state persistence & restore.
- `AUTH_SESSION_ISOLATION_REPORT.md` — This verification report.

### Deleted
- None.

---

## 6. New Authentication Architecture

```
Browser (Single Origin: e.g. http://localhost:5173 or https://shopsphere.com)
 ├── Tab 1 (/admin/*) ──► portal = 'admin'
 │     ├── sessionStorage['ss_tab_auth_admin'] = { accessToken, user }
 │     ├── Redux: state.auth.sessions.admin
 │     └── HttpOnly Cookie: ss_admin_rt
 ├── Tab 2 (/vendor/*) ─► portal = 'vendor'
 │     ├── sessionStorage['ss_tab_auth_vendor'] = { accessToken, user }
 │     ├── Redux: state.auth.sessions.vendor
 │     └── HttpOnly Cookie: ss_vendor_rt
 └── Tab 3 (/* storefront) ► portal = 'customer'
       ├── sessionStorage['ss_tab_auth_customer'] = { accessToken, user }
       ├── Redux: state.auth.sessions.customer
       └── HttpOnly Cookie: ss_customer_rt
```

Each portal has independent:
1. Tab `sessionStorage` cache (`accessToken` + sanitized `user`, zero `refreshToken`).
2. In-memory access token mirror & single-flight refresh lock inside `api.js`.
3. Redux state branch (`state.auth.sessions[portal]`).
4. Portal-named `HttpOnly` refresh cookie (`ss_admin_rt`, `ss_vendor_rt`, `ss_customer_rt`).
5. Backend `AuthSession` document bound to `{ sessionId, userId, portal, refreshTokenHash }`.

---

## 7. Token Storage Strategy

- **Access Token**: Short-lived JWT (`env.JWT_ACCESS_EXPIRES_IN`, default `'15m'`) kept in an in-memory map inside `api.js`, Redux `state.auth.sessions[portal].accessToken`, and per-tab/per-portal `sessionStorage` (`ss_tab_auth_<portal>`) for flicker-free F5 refreshes. Never written to `localStorage`. Legacy keys (`localStorage.accessToken`, `refreshToken`, `user`) are cleared on startup.
- **Refresh Token**: Stored **only** in portal-specific `HttpOnly` cookies (`ss_admin_rt`, `ss_vendor_rt`, `ss_customer_rt`) on the client and **only** as a SHA-256 hash (`refreshTokenHash`) in `AuthSession` on MongoDB (never plaintext in DB or `localStorage`/`sessionStorage`).

---

## 8. Cookie Configuration

Implemented in `server/src/utils/token.utils.js`:
- **Portal-Scoped Cookie Names**: `ss_admin_rt` (`admin`), `ss_vendor_rt` (`vendor`), `ss_customer_rt` (`customer`).
- **Security Attributes**:
  - `httpOnly: true` (blocks JS/XSS read access)
  - `secure: true` in production or HTTPS (`X-Forwarded-Proto: https`), `false` on HTTP `localhost` dev/test (configurable via `COOKIE_SECURE`)
  - `sameSite`: `'lax'` on same-origin / localhost dev; automatically `'none'` when HTTPS + cross-origin in production (configurable via `COOKIE_SAME_SITE`)
  - `path: '/'`, `maxAge` matched dynamically to `JWT_REFRESH_EXPIRES_IN` (default 7 days -> persists valid sessions across browser close/reopen)
  - Host-only by default (`domain` omitted unless `COOKIE_DOMAIN` explicitly configured), preserving clean subdomain isolation when hostnames differ (e.g., `admin.shopsphere.com` vs `vendor.shopsphere.com`).
- **Consistent Clearing**: `getClearRefreshCookieOptions(req)` passes matching `httpOnly`, `secure`, `sameSite`, `path`, and optional `domain` to `res.clearCookie` for only the logging-out portal.

---

## 9. Axios Interceptor Changes (`client/src/services/api.js`)

- **Deterministic Portal Routing**: `resolveRequestPortal(url, config)` inspects explicit `_portal` / `X-Auth-Portal`, then endpoint prefixes (`/admin`, `/super-admin` -> `admin`; `/vendor/` (excluding `/vendor-requests`), `/vendors/dashboard` -> `vendor`; `/cart`, `/wishlist`, `/addresses`, `/orders`, `/payments`, `/refunds`, `/returns`, `/users`, `/vendor-requests`, `/activity`, `/support`, `/customer` -> `customer`), falling back to `getCurrentBrowserPortal()` for shared endpoints (`/notifications`, `/chat`, `/auth/me`, `/auth/logout`).
- **Request Injection**: Attaches `Authorization: Bearer <token>` from `getPortalAccessToken(portal)` and `X-Auth-Portal: <portal>` (skipped on public auth credential URLs like `/auth/login`, `/auth/register`, `/auth/refresh-token`).
- **Single-Flight Concurrent 401 Refresh**: `refreshPromises[portal]` ensures concurrent `401` failures for one portal execute **exactly one** `POST /auth/refresh-token` (`{ portal }`, `withCredentials: true`), while parallel requests wait on that promise or immediately retry if the token rotated while in flight (`_sentAccessToken !== latestToken`).
- **Isolated Failure & No Infinite Loop**: `_retry = true` and exclusion of `/auth/refresh-token`, `/auth/logout`, and credential endpoints prevent loops. Refresh failure clears **only** the failing portal (`clearPortalAccessState(portal)` + `onPortalCleared`) and broadcasts `PORTAL_LOGOUT` only for that portal.

---

## 10. Redux State Changes (`client/src/store/slices/authSlice.js`, `store/index.js`, `hooks/useAuth.js`)

- Replaced flat `{ user, accessToken, isAuthenticated }` with `sessions: { customer, vendor, admin }`.
- `useAuth(portalOverride)` derives `activePortal` from `portalOverride` or React Router location, selecting `selectPortalSession(state, activePortal)`.
- Added `restorePortalSession(portal)` thunk (with `condition` guard preventing duplicate concurrent initializations) to validate cached tab tokens via `/auth/me` or silently restore from `HttpOnly` refresh cookie after browser reopen/new tab navigation.
- Synced Axios token rotation & expiry cleanup back into Redux via `registerAuthSyncHandlers` (`syncPortalSession`, `clearPortalAuth`) in `client/src/store/index.js`.
- `PortalAuthSynchronizer` in `AppRoutes.jsx` uses `BroadcastChannel` (`shopsphere_auth_sync`) + transient storage signal (no token payload) so logging out Admin logs out all Admin tabs immediately while leaving Vendor & Customer tabs untouched.

---

## 11. Backend Security Changes

- **Tracked Sessions & Hashed Tokens**: Every login/register/Google sign-in creates an `AuthSession` document with a random `sessionId` (`sid`), `portal`, `role`, SHA-256 `refreshTokenHash`, IP/UA metadata, and `expiresAt` TTL.
- **Rotation + Reuse Detection**: Each `/auth/refresh-token` verifies signature, `portal` match against request & live DB `user.role`, active `AuthSession`, and `refreshTokenHash`. Replay of an already-rotated token sets `isRevoked = true, revokedReason = 'refresh_token_reuse'` on that session only and rejects with `401`.
- **Immediate Revocation Checks**: `authenticate` (`auth.middleware.js`) and `initSocket` (`socket.js`) verify JWT signature/expiry, active DB user (`isActive`), role-portal consistency (`tokenPortal === userPortal`, `X-Auth-Portal === userPortal`), and `!session.isRevoked` when `decoded.sid` is present (preserving backwards compatibility with existing unit test tokens lacking `sid`).
- **Strict Role & Permission Isolation**: Added `requireCustomer` middleware across customer-exclusive routes (`cart`, `wishlist`, `addresses`, `orders`, `payments`, `refunds`, `returns`, `activity`, `customer/notifications`, `customer/support`, `customer/profile`, `customer/reviews`). Hardened `permission.middleware.js` (`'customer'` -> `'user'` normalization + populated custom role permissions) and credential-redacted `error.middleware.js`.

---

## 12. Admin, Vendor, and Customer Logout Behavior

- **Admin Logout** (`AdminHeader.jsx` or `Navbar.jsx` on `/admin/*`): Calls `logout('admin')` (`POST /auth/logout` with `{ portal: 'admin' }`, `optionalAuthenticate`), revokes only Admin `AuthSession`, clears only `ss_admin_rt` cookie, wipes `sessions.admin` + `sessionStorage['ss_tab_auth_admin']`, broadcasts `PORTAL_LOGOUT` for `'admin'`, and navigates to `/login?role=admin`. **Vendor and Customer stay logged in.**
- **Vendor Logout** (`VendorHeader.jsx` or `Navbar.jsx` on `/vendor/*`): Calls `logout('vendor')`, revokes only Vendor `AuthSession`, clears only `ss_vendor_rt` cookie, wipes `sessions.vendor` + `sessionStorage['ss_tab_auth_vendor']`, broadcasts `'vendor'` logout, and navigates to `/login?role=vendor`. **Admin and Customer stay logged in.**
- **Customer Logout** (`Navbar.jsx` on storefront `/*`): Calls `logout('customer')`, revokes only Customer `AuthSession`, clears only `ss_customer_rt` cookie, wipes `sessions.customer` + `sessionStorage['ss_tab_auth_customer']`, resets `cart`/`wishlist`/`unreadCount`, broadcasts `'customer'` logout, and navigates to `/`. **Admin and Vendor stay logged in.**

---

## 13. Test Cases and Actual Verification Results

Full test suite executed via `npm --prefix server test` after all edits (**33 test files passed / 33 total, 185 tests passed / 185 total**). Integration tests ran against Express + Supertest (and frontend Axios/Redux under mocked browser storage/adapter) using mocked Mongoose models in place of a live MongoDB Atlas connection.

| Scenario # | Requirement Verified | Verification File / Test Case | Observed Result |
|---|---|---|---|
| 1 | Admin login -> Admin session & cookie (`ss_admin_rt`), Admin access | `multiRoleSessionIsolation.test.js` / `clientSessionIsolation.test.js` | **Passed** |
| 2 | Vendor login -> Vendor session & cookie (`ss_vendor_rt`), Vendor access | `multiRoleSessionIsolation.test.js` / `clientSessionIsolation.test.js` | **Passed** |
| 3 | Customer login -> Customer session & cookie (`ss_customer_rt`), Customer access | `multiRoleSessionIsolation.test.js` / `clientSessionIsolation.test.js` | **Passed** |
| 4 | Simultaneous login of Admin, Vendor, Customer cookies & Redux states | `multiRoleSessionIsolation.test.js` (test 1) & `clientSessionIsolation.test.js` (test 3) | **Passed** |
| 5 | Logging into one portal does not overwrite or log out others | `multiRoleSessionIsolation.test.js` (test 1) & `clientSessionIsolation.test.js` (tests 1, 3) | **Passed** |
| 6 | Admin logout keeps Vendor & Customer logged in and refreshable | `multiRoleSessionIsolation.test.js` (test 1) & `clientSessionIsolation.test.js` (test 3) | **Passed** |
| 7 | Vendor logout keeps Admin & Customer logged in | `multiRoleSessionIsolation.test.js` (test 1) & `logout` with expired JWT (test 4) | **Passed** |
| 8 | Customer logout keeps Admin & Vendor logged in | `multiRoleSessionIsolation.test.js` (test 5) | **Passed** |
| 9 | Tab refresh restores isolated `sessionStorage` + `/auth/me` verification | `clientSessionIsolation.test.js` (`authSession`, `authSlice`) | **Passed** |
| 10 | Role API requests send matching portal `Authorization` + `X-Auth-Portal` | `clientSessionIsolation.test.js` (tests 1, 2) & `multiRoleSessionIsolation.test.js` (test 1) | **Passed** |
| 11 | Expired access token refreshes via `/auth/refresh-token` & retries request | `clientSessionIsolation.test.js` (test 2) & `multiRoleSessionIsolation.test.js` (test 1) | **Passed** |
| 12 | Invalid/reused refresh token -> `401` reuse detection revokes only failing portal | `multiRoleSessionIsolation.test.js` (test 2) & `clientSessionIsolation.test.js` (test 2) | **Passed** |
| 13 | Cross-role/header unauthorized access blocked with `403`, revoked sid with `401` | `multiRoleSessionIsolation.test.js` (tests 1, 3) & `productionReadiness.test.js` (`19/19`) & `rbac.test.js` (`6/6`) | **Passed** |
| 14 | Concurrent 401 requests trigger exactly 1 refresh request per portal | `clientSessionIsolation.test.js` (`refreshVendorCount === 1` on 3 concurrent calls) | **Passed** |
| 15 | Browser close/reopen (`sessionStorage` empty, HttpOnly cookies intact) restores active sessions | `clientSessionIsolation.test.js` (test 3 `restorePortalSession`) & `multiRoleSessionIsolation.test.js` (persistent `maxAge` cookies) | **Passed** |

Exact observed Vitest file counts:
- `tests/integration/multiRoleSessionIsolation.test.js`: **5 tests passed** (`3043ms`)
- `tests/integration/clientSessionIsolation.test.js`: **3 tests passed** (`791ms`)
- `tests/integration/productionReadiness.test.js`: **19 tests passed** (`297ms`)
- `tests/unit/rbac.test.js`: **6 tests passed** (`12ms`)
- `tests/integration/security.test.js`: **4 tests passed** (`46ms`)
- Total across all 33 server + client-isolation suites: **33 files passed, 185 tests passed, 0 failed**.

---

## 14. Build and Lint Results

- **Targeted ESLint (All 13 Created/Modified Auth Files)**:
  ```
  npx eslint src/utils/authSession.js src/services/api.js src/services/auth.service.js src/store/index.js src/store/slices/authSlice.js src/hooks/useAuth.js src/hooks/usePermission.js src/routes/ProtectedRoute.jsx src/routes/AppRoutes.jsx src/components/admin/AdminHeader.jsx src/components/vendor/VendorHeader.jsx src/components/layout/Navbar.jsx src/pages/auth/Login.jsx
  ```
  Result: **Passed (`0` errors, `0` warnings, exit code `0`)**.
- **Full Repository ESLint (`npm --prefix client run lint`)**:
  Result: Exited `1` with **`75` pre-existing problems (`66` errors, `9` warnings)** strictly in unrelated pre-existing files (e.g., `RecentUsers.jsx`, `TopProducts.jsx`, `UserDetails.jsx`, `VendorDetails.jsx`, `Coupons.jsx`, `Reviews.jsx`, `adminDashboardSlice.js`, `adminVendorsSlice.js`). **0 errors/warnings** in any file touched by this change.
- **Frontend Production Build (`npm --prefix client run build`)**:
  Result: **Passed (exit code `0`)** — Vite v8.1.5 transformed **317 modules** cleanly in **546ms**.

---

## 15. Remaining Issues / Deployment Notes

1. **Cross-Origin Dev vs Hosted Render Backend (`client/.env`)**: Currently `client/.env` points `VITE_API_BASE_URL` to `https://e-commerce1-zifd.onrender.com/api/v1`. Until the updated backend is deployed to Render (or `VITE_API_BASE_URL=http://localhost:5000/api/v1` is used locally), live browser requests against Render will still hit the older backend build. Additionally, strict browser third-party cookie settings block cross-site cookies between `http://localhost:5173` and `https://...onrender.com` unless served from a same-site proxy/domain or HTTPS cross-origin with `SameSite=None; Secure`.
2. **Pre-existing Unrelated ESLint Debt**: 75 lint diagnostics remain in legacy non-auth files (`RecentUsers.jsx`, `Coupons.jsx`, etc.), left untouched per scope discipline.
3. **Interactive Multi-Tab Browser & Postman Manual Smoke Test**: Programmatic integration & interceptor/Redux unit suites verified all 15 scenarios under Vitest + Supertest; a final manual smoke pass against live running frontend + backend with real MongoDB and Postman is recommended after deploying both apps.

---

## 16. Production Deployment Environment Variables & Configuration

Set these required environment variables on your backend host (Render/Railway/VPS) and frontend host (Vercel/Netlify):

### Backend (`server/.env`)
```env
NODE_ENV=production
PORT=5000
API_PREFIX=/api/v1

# Exact frontend origins allowed to send credentials & cookies
CLIENT_URL=https://your-frontend-domain.com
FRONTEND_URL=https://your-frontend-domain.com
ALLOWED_ORIGINS=https://your-frontend-domain.com,https://admin.your-domain.com,https://vendor.your-domain.com

# Strong distinct 32+ char secrets
JWT_ACCESS_SECRET=<strong-random-64-char-secret>
JWT_REFRESH_SECRET=<distinct-strong-random-64-char-secret>
COOKIE_SECRET=<distinct-strong-random-32-char-secret>

# Short-lived access token + persistent refresh window
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Optional cookie overrides:
# Leave COOKIE_DOMAIN unset for host-only isolation across subdomains.
# If API and Frontend are on different domains over HTTPS, ensure HTTPS + SameSite=None:
COOKIE_SECURE=true
COOKIE_SAME_SITE=none
# COOKIE_DOMAIN=.your-domain.com  # Only if sharing cookies intentionally across subdomains
```

### Frontend (`client/.env.production`)
```env
VITE_API_BASE_URL=https://your-api-domain.com/api/v1
```

### Reverse Proxy / Hosting Checklist
- Enable **HTTPS termination** and ensure `X-Forwarded-Proto: https` is forwarded to Express (so `getRefreshCookieOptions(req)` enables `Secure` reliably).
- Ensure `corsOptions` (`credentials: true`, `allowedHeaders` including `X-Auth-Portal`, `exposedHeaders: ['Set-Cookie']`) matches deployed frontend origins.
- Verify MongoDB TTL index on `AuthSession` (`expiresAt`, `expireAfterSeconds: 0`) is created during `createDatabaseIndexes()` on boot.
