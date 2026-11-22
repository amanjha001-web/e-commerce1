export const AUTH_PORTALS = Object.freeze({
  ADMIN: "admin",
  VENDOR: "vendor",
  CUSTOMER: "customer",
});

export const ALL_AUTH_PORTALS = Object.freeze([
  AUTH_PORTALS.ADMIN,
  AUTH_PORTALS.VENDOR,
  AUTH_PORTALS.CUSTOMER,
]);

const TAB_STORAGE_KEYS = Object.freeze({
  admin: "ss_tab_auth_admin",
  vendor: "ss_tab_auth_vendor",
  customer: "ss_tab_auth_customer",
});

const AUTH_BROADCAST_CHANNEL = "shopsphere_portal_auth_sync";
const LEGACY_LOCAL_EVENT_KEY = "ss_portal_auth_event";

const isBrowser = typeof window !== "undefined";
let tabSyncChannel = null;
const memoryTabId =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const normalizePortal = (rawPortal) => {
  if (!rawPortal) return null;
  const clean = String(rawPortal)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (["admin", "super_admin", "superadmin"].includes(clean)) {
    return AUTH_PORTALS.ADMIN;
  }
  if (["vendor", "seller"].includes(clean)) {
    return AUTH_PORTALS.VENDOR;
  }
  if (["customer", "user", "buyer"].includes(clean)) {
    return AUTH_PORTALS.CUSTOMER;
  }
  return null;
};

export const roleToPortal = (role) =>
  normalizePortal(role) || AUTH_PORTALS.CUSTOMER;

export const getPortalFromPathname = (pathname = "", search = "") => {
  const cleanPath = String(pathname || "").toLowerCase();

  if (cleanPath === "/admin" || cleanPath.startsWith("/admin/")) {
    return AUTH_PORTALS.ADMIN;
  }
  if (cleanPath === "/vendor" || cleanPath.startsWith("/vendor/")) {
    return AUTH_PORTALS.VENDOR;
  }
  if (cleanPath.startsWith("/login") || cleanPath.startsWith("/auth")) {
    try {
      const params = new URLSearchParams(search || "");
      const requested = normalizePortal(
        params.get("portal") || params.get("role"),
      );
      if (requested) return requested;
    } catch {
      // Fallback cleanly to customer
    }
  }
  return AUTH_PORTALS.CUSTOMER;
};

export const getCurrentBrowserPortal = () => {
  if (!isBrowser) return AUTH_PORTALS.CUSTOMER;
  return getPortalFromPathname(
    window.location?.pathname || "",
    window.location?.search || "",
  );
};

export const getPortalLoginPath = (portal = AUTH_PORTALS.CUSTOMER) => {
  const normalized = normalizePortal(portal);
  if (normalized === AUTH_PORTALS.ADMIN) return "/login?role=admin";
  if (normalized === AUTH_PORTALS.VENDOR) return "/login?role=vendor";
  return "/login";
};

const extractApiPath = (rawUrl = "") => {
  if (!rawUrl) return "/";
  let path = String(rawUrl).split("?")[0];
  try {
    if (/^https?:\/\//i.test(path)) {
      path = new URL(path).pathname;
    }
  } catch {
    // Keep raw path if URL parsing fails
  }
  const v1Index = path.toLowerCase().indexOf("/api/v1");
  if (v1Index !== -1) {
    path = path.slice(v1Index + 7);
  }
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  return path.toLowerCase();
};

export const resolveRequestPortal = (url = "", config = {}) => {
  const explicit =
    config?._portal ||
    config?.portal ||
    config?.headers?.["X-Auth-Portal"] ||
    config?.headers?.["x-auth-portal"];
  const normalizedExplicit = normalizePortal(explicit);
  if (normalizedExplicit) {
    return normalizedExplicit;
  }

  const path = extractApiPath(url);

  if (
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/super-admin" ||
    path.startsWith("/super-admin/") ||
    path === "/superadmin" ||
    path.startsWith("/superadmin/")
  ) {
    return AUTH_PORTALS.ADMIN;
  }

  if (
    ((path === "/vendor" || path.startsWith("/vendor/")) &&
      !path.startsWith("/vendor-requests")) ||
    path === "/vendors/dashboard" ||
    path.startsWith("/vendors/dashboard/")
  ) {
    return AUTH_PORTALS.VENDOR;
  }

  if (
    path === "/customer" ||
    path.startsWith("/customer/") ||
    path === "/cart" ||
    path.startsWith("/cart/") ||
    path === "/wishlist" ||
    path.startsWith("/wishlist/") ||
    path === "/addresses" ||
    path.startsWith("/addresses/") ||
    path === "/orders" ||
    path.startsWith("/orders/") ||
    path === "/payments" ||
    path.startsWith("/payments/") ||
    path === "/refunds" ||
    path.startsWith("/refunds/") ||
    path === "/returns" ||
    path.startsWith("/returns/") ||
    path === "/users" ||
    path.startsWith("/users/") ||
    path === "/vendor-requests" ||
    path.startsWith("/vendor-requests/") ||
    path === "/activity" ||
    path.startsWith("/activity/") ||
    path === "/support" ||
    path.startsWith("/support/")
  ) {
    return AUTH_PORTALS.CUSTOMER;
  }

  // Shared endpoints (/notifications, /chat, /auth/me, /auth/logout, etc.) follow current tab's portal
  return getCurrentBrowserPortal();
};

export const readPortalSession = (portal = AUTH_PORTALS.CUSTOMER) => {
  if (!isBrowser) return null;
  const key = TAB_STORAGE_KEYS[normalizePortal(portal) || AUTH_PORTALS.CUSTOMER];
  try {
    const raw = window.sessionStorage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.accessToken || !parsed.user) return null;

    const userPortal = roleToPortal(parsed.user?.role);
    const targetPortal = normalizePortal(portal) || AUTH_PORTALS.CUSTOMER;
    if (userPortal !== targetPortal) {
      window.sessionStorage?.removeItem(key);
      return null;
    }

    return {
      accessToken: String(parsed.accessToken),
      user: parsed.user,
    };
  } catch {
    return null;
  }
};

export const writePortalSession = (portal, { accessToken, user }) => {
  if (!isBrowser) return;
  const targetPortal = normalizePortal(portal) || AUTH_PORTALS.CUSTOMER;
  const key = TAB_STORAGE_KEYS[targetPortal];
  if (!accessToken || !user) return;

  try {
    // Store only short-lived accessToken + sanitized user profile in per-tab sessionStorage.
    // Refresh tokens stay strictly in portal-scoped HttpOnly cookies.
    window.sessionStorage?.setItem(
      key,
      JSON.stringify({
        accessToken,
        user,
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore sessionStorage quota issues cleanly
  }
};

export const clearPortalSession = (portal = AUTH_PORTALS.CUSTOMER) => {
  if (!isBrowser) return;
  const targetPortal = normalizePortal(portal) || AUTH_PORTALS.CUSTOMER;
  const key = TAB_STORAGE_KEYS[targetPortal];
  try {
    window.sessionStorage?.removeItem(key);
  } catch {
    // Safe fallback
  }
};

export const clearLegacyGlobalAuthKeys = () => {
  if (!isBrowser) return;
  try {
    window.localStorage?.removeItem("accessToken");
    window.localStorage?.removeItem("refreshToken");
    window.localStorage?.removeItem("user");
  } catch {
    // Ignore storage access errors
  }
};

const getBroadcastChannel = () => {
  if (!isBrowser || typeof BroadcastChannel === "undefined") return null;
  if (!tabSyncChannel) {
    try {
      tabSyncChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    } catch {
      tabSyncChannel = null;
    }
  }
  return tabSyncChannel;
};

export const broadcastPortalAuthEvent = (type, portal) => {
  if (!isBrowser) return;
  const targetPortal = normalizePortal(portal);
  if (!targetPortal) return;

  const payload = {
    type,
    portal: targetPortal,
    senderId: memoryTabId,
    ts: Date.now(),
  };

  const bc = getBroadcastChannel();
  if (bc) {
    try {
      bc.postMessage(payload);
    } catch {
      // Fallback below
    }
  }

  // Lightweight cross-tab notification without writing any token
  try {
    window.localStorage?.setItem(LEGACY_LOCAL_EVENT_KEY, JSON.stringify(payload));
    window.localStorage?.removeItem(LEGACY_LOCAL_EVENT_KEY);
  } catch {
    // Safe fallback
  }
};

export const subscribePortalAuthEvents = (handler) => {
  if (!isBrowser || typeof handler !== "function") return () => {};

  const handlePayload = (payload) => {
    if (!payload || payload.senderId === memoryTabId) return;
    if (!normalizePortal(payload.portal)) return;
    handler(payload);
  };

  const bc = getBroadcastChannel();
  const onChannelMsg = (event) => handlePayload(event?.data);
  if (bc) {
    bc.addEventListener("message", onChannelMsg);
  }

  const onStorage = (event) => {
    if (event.key !== LEGACY_LOCAL_EVENT_KEY || !event.newValue) return;
    try {
      handlePayload(JSON.parse(event.newValue));
    } catch {
      // Ignore malformed events
    }
  };
  window.addEventListener("storage", onStorage);

  return () => {
    if (bc) {
      bc.removeEventListener("message", onChannelMsg);
    }
    window.removeEventListener("storage", onStorage);
  };
};
