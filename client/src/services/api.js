import axios from "axios";
import {
  clearPortalSession,
  broadcastPortalAuthEvent,
  readPortalSession,
  resolveRequestPortal,
  writePortalSession,
} from "../utils/authSession";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// In-memory access tokens keyed strictly by portal (`admin`, `vendor`, `customer`)
const inMemoryTokens = {
  admin: null,
  vendor: null,
  customer: null,
};

// Single-flight in-progress refresh promise per portal to prevent duplicate concurrent refreshes
const refreshPromises = {
  admin: null,
  vendor: null,
  customer: null,
};

let authSyncHandlers = {
  onPortalRefreshed: null,
  onPortalCleared: null,
};

export const registerAuthSyncHandlers = (handlers = {}) => {
  authSyncHandlers = {
    ...authSyncHandlers,
    ...handlers,
  };
};

export const getPortalAccessToken = (portal = "customer") => {
  if (inMemoryTokens[portal]) {
    return inMemoryTokens[portal];
  }
  const stored = readPortalSession(portal);
  if (stored?.accessToken) {
    inMemoryTokens[portal] = stored.accessToken;
    return stored.accessToken;
  }
  return null;
};

export const setPortalAccessToken = (portal, token, user = null) => {
  if (!portal || !(portal in inMemoryTokens)) return;
  inMemoryTokens[portal] = token || null;
  if (token && user) {
    writePortalSession(portal, { accessToken: token, user });
  }
};

export const clearPortalAccessState = (portal) => {
  if (!portal || !(portal in inMemoryTokens)) return;
  inMemoryTokens[portal] = null;
  clearPortalSession(portal);
};

const PUBLIC_CREDENTIAL_AUTH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/verify-otp",
  "/auth/verify-email",
  "/auth/send-verification-otp",
  "/auth/check-username",
  "/auth/check-email",
  "/auth/google",
  "/auth/refresh-token",
];

const isCredentialOrRefreshUrl = (url = "") => {
  const lower = String(url || "").toLowerCase();
  return PUBLIC_CREDENTIAL_AUTH_PATHS.some((path) => lower.includes(path));
};

export const refreshPortalSessionRequest = async (portal = "customer") => {
  const targetPortal = portal in inMemoryTokens ? portal : "customer";

  if (refreshPromises[targetPortal]) {
    return refreshPromises[targetPortal];
  }

  refreshPromises[targetPortal] = (async () => {
    try {
      const response = await axios.post(
        `${API_BASE_URL}/auth/refresh-token`,
        { portal: targetPortal },
        {
          withCredentials: true,
          headers: {
            "Content-Type": "application/json",
            "X-Auth-Portal": targetPortal,
          },
        },
      );

      const payload = response.data?.data ?? response.data;
      const newAccessToken = payload?.accessToken;
      const resolvedUser = payload?.user || readPortalSession(targetPortal)?.user;

      if (!newAccessToken) {
        throw new Error("New access token not received.");
      }

      inMemoryTokens[targetPortal] = newAccessToken;
      if (resolvedUser) {
        writePortalSession(targetPortal, {
          accessToken: newAccessToken,
          user: resolvedUser,
        });
      }

      authSyncHandlers.onPortalRefreshed?.({
        portal: targetPortal,
        accessToken: newAccessToken,
        user: resolvedUser || null,
      });

      return {
        portal: targetPortal,
        accessToken: newAccessToken,
        user: resolvedUser || null,
      };
    } catch (refreshError) {
      clearPortalAccessState(targetPortal);
      authSyncHandlers.onPortalCleared?.({ portal: targetPortal });
      broadcastPortalAuthEvent("PORTAL_LOGOUT", targetPortal);
      throw refreshError;
    } finally {
      refreshPromises[targetPortal] = null;
    }
  })();

  return refreshPromises[targetPortal];
};

// ==============================
// REQUEST INTERCEPTOR
// ==============================
api.interceptors.request.use(
  (config) => {
    const portal = resolveRequestPortal(config.url, config);
    config._portal = portal;

    config.headers = config.headers || {};
    config.headers["X-Auth-Portal"] = portal;

    if (!isCredentialOrRefreshUrl(config.url)) {
      const accessToken = getPortalAccessToken(portal);
      if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
        config._sentAccessToken = accessToken;
      }
    }

    return config;
  },
  (error) => Promise.reject(error),
);

// ==============================
// RESPONSE INTERCEPTOR
// ==============================
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (!error.response) {
      return Promise.reject({
        message: "Network error. Please check your connection.",
        originalError: error,
      });
    }

    const portal =
      originalRequest?._portal ||
      resolveRequestPortal(originalRequest?.url, originalRequest);

    const isLogoutRequest = String(originalRequest?.url || "")
      .toLowerCase()
      .includes("/auth/logout");

    if (
      error.response.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isCredentialOrRefreshUrl(originalRequest.url) &&
      !isLogoutRequest
    ) {
      originalRequest._retry = true;

      try {
        const latestToken = getPortalAccessToken(portal);
        if (
          latestToken &&
          originalRequest._sentAccessToken &&
          latestToken !== originalRequest._sentAccessToken
        ) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${latestToken}`;
          originalRequest.headers["X-Auth-Portal"] = portal;
          return api(originalRequest);
        }

        const refreshed = await refreshPortalSessionRequest(portal);
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        originalRequest.headers["X-Auth-Portal"] = portal;

        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export default api;
