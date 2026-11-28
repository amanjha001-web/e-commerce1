# 03 – Frontend (`client/`)

## 1. Bootstrap

- `index.html` – loads Inter font and `https://checkout.razorpay.com/v1/checkout.js`.
- `src/main.jsx` – `React.StrictMode` → `Provider(store)` → `ThemeProvider` → `App`; imports `index.css` (Tailwind 4).
- `src/App.jsx` → `routes/AppRoutes.jsx`.
- `vite.config.js` – plugins `react()` and `tailwindcss()`.
- `.env`: `VITE_API_BASE_URL` (falls back to `http://localhost:5000/api/v1` in `services/api.js`). Optional `VITE_RAZORPAY_KEY_ID`.

## 2. Folder map (`client/src`)

| Folder | Contents |
|--------|----------|
| `routes/` | `AppRoutes`, `AuthRoutes`, `CustomerRoutes`, `VendorRoutes`, `AdminRoutes`, `ProtectedRoute` |
| `layouts/` | `AdminLayout`, `AuthLayout`, `MainLayout`, `VendorLayout` |
| `pages/` | `auth/`, `customer/`, `vendor/`, `admin/` (see §4) |
| `components/` | `common/` (Button, Input, Modal, Image, Loader, Pagination, Tabs, …), `layout/` (Header, Navbar, Footer, Sidebar, TopBar, MobileMenu…), `auth/`, `cart/`, `checkout/`, `order/`, `product/`, `review/`, `search/`, `wishlist/`, `notification/`, `chat/`, `vendor/`, `admin/{coupons,dashboard,orders,payments,products,reports,settings,support,users,vendors}` |
| `store/` | Redux store + slices (see §5) |
| `services/` | Axios API layer (see §6) |
| `hooks/` | `useAuth`, `useCart`, `useDebounce`, `usePagination`, `usePermission`, `useTheme` |
| `context/` | `ThemeContext`, `ThemeProvider` (light/dark) |
| `constants/` | `orderStatus`, `paymentStatus`, `roles`, `routes` |
| `utils/` | `authSession`, `chatHelpers`, `formatCurrency`, `formatDate`, `helpers`, `permissions`, `storage` |
| `assets/` | fonts, icons, images (banners, categories, hero, products, vendors) |

## 3. Routing

`AppRoutes` wraps everything in `BrowserRouter` plus `PortalAuthSynchronizer`:

- Cleans legacy global auth keys once.
- Lazily restores **only the active portal's** session (portal derived from URL path: `/admin`, `/vendor`, otherwise customer).
- Listens to cross-tab `PORTAL_LOGIN` / `PORTAL_LOGOUT` events (BroadcastChannel) within the same portal.

Route groups: `/login/*` & `/auth/*` (AuthRoutes), `/vendor/*`, `/admin/*`, and `/*` (customer). Shortcuts `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-otp` redirect into `/login/...`.

| Group | Paths |
|-------|-------|
| Customer | `/`, `/products`, `/products/:productId`, `/categories`, `/about`, `/contact`, `/faq`, `/privacy-policy`, `/terms`, `/terms-and-conditions`, `/shipping-policy`, `/become-seller`, `/seller/request-status`, `/cart`, `/checkout`, `/orders`, `/orders/:orderId`, `/profile`, `/addresses`, `/wishlist`, `/reviews`, `/notifications`, `/chat`, `/chat/:conversationId`, `/support` |
| Auth | `register`, `forgot-password`, `reset-password`, `verify-email`, `verify-otp` (under `/login`) |
| Vendor (`/vendor/…`) | `dashboard`, `products`, `products/add`, `products/edit/:productId`, `inventory`, `orders`, `orders/:orderId`, `coupons`, `earnings`, `payouts`, `reviews`, `profile`, `store-settings`, `support` |
| Admin (`/admin/…`) | `dashboard`, `users`, `users/:userId`, `vendors`, `vendor-requests`, `products`, `categories`, `brands`, `banners`, `orders`, `refunds`, `payments`, `coupons`, `reports`, `support`, `notifications`, `settings`, `permissions` |

`ProtectedRoute({ allowedRoles })`: derives portal, restores session if needed, shows `Loader` while hydrating, redirects unauthenticated users to the portal login, and redirects wrong-role users to `/`, `/vendor` or `/admin`.

## 4. Pages

- **customer:** About, Addresses, BecomeSeller, Cart, Categories, Chat, Checkout, Contact, FAQ, Home, Notifications, OrderDetails, Orders, PrivacyPolicy, ProductDetails, Products, Profile, Reviews, SellerRequestStatus, ShippingPolicy, Support, Terms, Wishlist
- **vendor:** AddProduct, Coupons, Dashboard, Earnings, EditProduct, Inventory, OrderDetails, Orders, Payouts, Products, Profile, Reviews, StoreSettings, Support
- **admin:** Banners(+Container), Brands, Categories, Coupons(+Container), Dashboard, Notifications, Orders, Payments(+Container), Permissions, Products, Refunds, Reports, Settings, Support, UserDetails, Users, VendorRequests(+Container), Vendors
- **auth:** ForgotPassword, Login, Register, ResetPassword, VerifyEmail, VerifyOTP

`Home.jsx` loads: categories (`categoryService.getCategories`), one global public coupon (`couponService.getPublicCoupons({scope:'global', limit:1})`), active banners (if none in the store), and home product sections (flash sale / trending / best sellers / new arrivals).

## 5. Redux store (`store/index.js`)

Slices: `auth`, `user`, `cart`, `product`, `wishlist`, `notification`, `ui`, `vendorDashboard`, `vendor`, `vendorRequests`, and admin slices (`adminDashboard`, `adminOrders`, `adminUsers`, `adminVendors`, `adminBanners`, `adminCoupons`, `adminPayments`, `adminTaxes`, `adminShipping`). Thunks: `cartThunk`, `productThunk`, `wishlistThunk`. `serializableCheck` is off; DevTools disabled in production. The store registers `registerAuthSyncHandlers` so token refresh/clear events from Axios update `authSlice`.

`authSlice` stores sessions **per portal** (`selectPortalSession(state, portal)`), with `restorePortalSession`, `syncPortalSession`, `clearPortalAuth`.

## 6. API layer (`services/`)

`api.js` – single Axios instance (`baseURL = VITE_API_BASE_URL`, `withCredentials: true`):

- In-memory access token per portal (+ persisted session helper in `utils/authSession`).
- Request interceptor adds `Authorization: Bearer <token>` and `X-Auth-Portal: <portal>`.
- Response interceptor: on 401 performs a **single-flight refresh** per portal via `POST /auth/refresh-token`, retries the request, and clears the portal on failure.
- Public credential paths (`/auth/login`, `/auth/register`, …) skip refresh logic.

Service modules: address, admin, auth, banners, brand, cart, category, chat, coupon, inventory, notification, order, payment, product, review, shipping, support, tax, user, vendor, vendorRequest, wishlist.

## 7. Session isolation (`utils/authSession.js`)

- Portals: `admin`, `vendor`, `customer` (aliases normalised: `user/buyer→customer`, `seller→vendor`, `super_admin→admin`).
- Tab-scoped storage keys: `ss_tab_auth_<portal>`; cross-tab sync via BroadcastChannel `shopsphere_portal_auth_sync` (with localStorage event fallback).
- Helpers: `getPortalFromPathname`, `getPortalLoginPath`, `readPortalSession`, `writePortalSession`, `clearPortalSession`, `broadcastPortalAuthEvent`, `subscribePortalAuthEvents`, `clearLegacyGlobalAuthKeys`.

## 8. Checkout & Razorpay (client side)

`pages/customer/Checkout.jsx`: creates the order (`POST /orders`), then for online payment calls the payments API to get `{ keyId, razorpayOrderId, amount, currency, orderId }`, loads `window.Razorpay` (script is also in `index.html`; fetched on demand if missing), opens checkout, and on success posts `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` to the verify-payment endpoint. Key resolution: server `keyId` → `VITE_RAZORPAY_KEY_ID` → placeholder.

## 9. Common UI components

`components/common/Image.jsx` renders an `<img>` with skeleton while loading and falls back to `/images/placeholder.png` on error. Other primitives: Avatar, Badge, Breadcrumb, Button, Checkbox, ConfirmModal, Dropdown, EmptyState, ErrorMessage, Input, Loader, Modal, Pagination, ProtectedContent, Radio, SearchInput, Select, Skeleton, Spinner, Tabs, Textarea, Tooltip.
