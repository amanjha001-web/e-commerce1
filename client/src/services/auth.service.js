import api from "./api";
import { normalizePortal } from "../utils/authSession";

const buildPortalConfig = (portal) => {
  const target = normalizePortal(portal);
  if (!target) return undefined;
  return {
    _portal: target,
    headers: {
      "X-Auth-Portal": target,
    },
  };
};

const authService = {
  register: async (userData, portal = null) => {
    const targetPortal = normalizePortal(portal || userData?.portal || userData?.role);
    const response = await api.post(
      "/auth/register",
      targetPortal ? { ...userData, portal: targetPortal } : userData,
      buildPortalConfig(targetPortal),
    );
    return response.data;
  },

  login: async (credentials, portal = null) => {
    const targetPortal = normalizePortal(portal || credentials?.portal || credentials?.role);
    const response = await api.post(
      "/auth/login",
      targetPortal ? { ...credentials, portal: targetPortal } : credentials,
      buildPortalConfig(targetPortal),
    );
    return response.data;
  },

  logout: async (portal = null) => {
    const targetPortal = normalizePortal(portal);
    const response = await api.post(
      "/auth/logout",
      targetPortal ? { portal: targetPortal } : {},
      buildPortalConfig(targetPortal),
    );
    return response.data;
  },

  refreshToken: async (portal = null) => {
    const targetPortal = normalizePortal(portal);
    const response = await api.post(
      "/auth/refresh-token",
      targetPortal ? { portal: targetPortal } : {},
      buildPortalConfig(targetPortal),
    );
    return response.data;
  },

  getCurrentUser: async (portal = null) => {
    const response = await api.get("/auth/me", buildPortalConfig(portal));
    return response.data;
  },

  getActiveSessions: async (portal = null) => {
    const targetPortal = normalizePortal(portal);
    const response = await api.get("/auth/sessions", {
      ...buildPortalConfig(targetPortal),
      params: targetPortal ? { portal: targetPortal } : undefined,
    });
    return response.data;
  },

  verifyEmail: async (data) => {
    const response = await api.post("/auth/verify-email", data);
    return response.data;
  },

  sendVerificationOTP: async (data) => {
    const response = await api.post("/auth/send-verification-otp", data);
    return response.data;
  },

  verifyOTP: async (data) => {
    const response = await api.post("/auth/verify-otp", data);
    return response.data;
  },

  forgotPassword: async (data) => {
    const response = await api.post("/auth/forgot-password", data);
    return response.data;
  },

  resetPassword: async (token, data) => {
    const response = await api.post(`/auth/reset-password/${token}`, data);
    return response.data;
  },

  changePassword: async (data, portal = null) => {
    const response = await api.patch(
      "/auth/change-password",
      data,
      buildPortalConfig(portal),
    );
    return response.data;
  },

  googleLogin: async (data, portal = null) => {
    const targetPortal = normalizePortal(portal || data?.portal || data?.role);
    const response = await api.post(
      "/auth/google",
      targetPortal ? { ...data, portal: targetPortal } : data,
      buildPortalConfig(targetPortal),
    );
    return response.data;
  },

  checkUsername: async (username) => {
    const response = await api.get(
      `/auth/check-username/${encodeURIComponent(username)}`,
    );
    return response.data;
  },

  checkEmail: async (email) => {
    const response = await api.get(
      `/auth/check-email/${encodeURIComponent(email)}`,
    );
    return response.data;
  },
};

export default authService;
