import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import authService from "../../services/auth.service";
import userService from "../../services/user.service";
import {
  refreshPortalSessionRequest,
  setPortalAccessToken,
  clearPortalAccessState,
} from "../../services/api";
import {
  AUTH_PORTALS,
  broadcastPortalAuthEvent,
  clearPortalSession,
  getCurrentBrowserPortal,
  normalizePortal,
  readPortalSession,
  roleToPortal,
  writePortalSession,
} from "../../utils/authSession";

const createEmptyPortalState = (portal) => {
  const cached = readPortalSession(portal);
  if (cached?.accessToken && cached?.user) {
    setPortalAccessToken(portal, cached.accessToken, cached.user);
    return {
      user: cached.user,
      accessToken: cached.accessToken,
      isAuthenticated: true,
      loading: false,
      initializing: false,
      hydrated: false,
      updatingProfile: false,
      error: null,
    };
  }

  return {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    loading: false,
    initializing: false,
    hydrated: false,
    updatingProfile: false,
    error: null,
  };
};

const initialState = {
  sessions: {
    [AUTH_PORTALS.CUSTOMER]: createEmptyPortalState(AUTH_PORTALS.CUSTOMER),
    [AUTH_PORTALS.VENDOR]: createEmptyPortalState(AUTH_PORTALS.VENDOR),
    [AUTH_PORTALS.ADMIN]: createEmptyPortalState(AUTH_PORTALS.ADMIN),
  },
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  fallback;

const extractArgPortal = (arg) =>
  arg && typeof arg === "object" ? arg.portal : arg;

const resolveThunkPortal = (argPortal, fallbackPortal = null) =>
  normalizePortal(extractArgPortal(argPortal)) ||
  fallbackPortal ||
  getCurrentBrowserPortal();

// =========================
// Restore / Verify Portal Session (Cookie or Tab Cache)
// =========================

export const restorePortalSession = createAsyncThunk(
  "auth/restorePortalSession",
  async (portalArg, { getState, rejectWithValue }) => {
    const portal = resolveThunkPortal(portalArg);
    const currentSession = getState()?.auth?.sessions?.[portal];

    try {
      // Case 1: Tab sessionStorage already has token & user -> verify against backend DB/session
      if (currentSession?.accessToken && currentSession?.user) {
        const meRes = await authService.getCurrentUser(portal);
        const user = meRes?.data ?? meRes;
        if (!user) {
          throw new Error("Session user not found");
        }
        const verifiedPortal = roleToPortal(user.role);
        if (verifiedPortal !== portal) {
          throw new Error("Portal role mismatch");
        }
        const latestToken =
          readPortalSession(portal)?.accessToken || currentSession.accessToken;
        writePortalSession(portal, { accessToken: latestToken, user });
        setPortalAccessToken(portal, latestToken, user);
        return { portal, user, accessToken: latestToken };
      }

      // Case 2: Fresh tab or reopened browser -> restore silently from portal's HttpOnly cookie
      const refreshed = await refreshPortalSessionRequest(portal);
      let user = refreshed?.user;
      if (!user && refreshed?.accessToken) {
        const meRes = await authService.getCurrentUser(portal);
        user = meRes?.data ?? meRes;
      }

      if (!refreshed?.accessToken || !user) {
        throw new Error("No active session");
      }

      if (roleToPortal(user.role) !== portal) {
        clearPortalAccessState(portal);
        throw new Error("Portal role mismatch");
      }

      writePortalSession(portal, { accessToken: refreshed.accessToken, user });
      setPortalAccessToken(portal, refreshed.accessToken, user);
      return { portal, user, accessToken: refreshed.accessToken };
    } catch (error) {
      clearPortalAccessState(portal);
      return rejectWithValue({
        portal,
        message: getErrorMessage(error, "No active session"),
      });
    }
  },
  {
    condition: (portalArg, { getState }) => {
      const portal = resolveThunkPortal(portalArg);
      const force = Boolean(portalArg && typeof portalArg === "object" && portalArg.force);
      const session = getState()?.auth?.sessions?.[portal];
      if (!session) return false;
      if (session.initializing) return false;
      return force || !session.hydrated;
    },
  },
);

// =========================
// Login
// =========================

export const login = createAsyncThunk(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    const targetPortal = resolveThunkPortal(
      credentials?.portal || credentials?.role,
    );

    try {
      const response = await authService.login(credentials, targetPortal);
      const data = response?.data ?? response;
      const user = data?.user;
      const accessToken = data?.accessToken;

      if (!user || !accessToken) {
        throw new Error("Authentication response missing credentials");
      }

      const actualPortal = roleToPortal(user.role);
      if (actualPortal !== targetPortal) {
        // Immediately revoke mismatched cookie/session on backend just in case
        await authService.logout(actualPortal).catch(() => {});
        return rejectWithValue({
          portal: targetPortal,
          message:
            "Your account does not have permission to log in through this portal.",
        });
      }

      setPortalAccessToken(targetPortal, accessToken, user);
      writePortalSession(targetPortal, { accessToken, user });
      broadcastPortalAuthEvent("PORTAL_LOGIN", targetPortal);

      return { ...response, _portal: targetPortal };
    } catch (error) {
      return rejectWithValue({
        portal: targetPortal,
        message: getErrorMessage(error, "Login failed"),
      });
    }
  },
);

// =========================
// Register
// =========================

export const register = createAsyncThunk(
  "auth/register",
  async (userData, { rejectWithValue }) => {
    const targetPortal = resolveThunkPortal(userData?.portal || userData?.role);

    try {
      const response = await authService.register(userData, targetPortal);
      const data = response?.data ?? response;
      const user = data?.user;
      const accessToken = data?.accessToken;

      if (user && accessToken) {
        const actualPortal = roleToPortal(user.role);
        setPortalAccessToken(actualPortal, accessToken, user);
        writePortalSession(actualPortal, { accessToken, user });
      }

      return { ...response, _portal: targetPortal };
    } catch (error) {
      return rejectWithValue({
        portal: targetPortal,
        message: getErrorMessage(error, "Registration failed"),
      });
    }
  },
);

// =========================
// Forgot / Reset Password
// =========================

export const forgotPassword = createAsyncThunk(
  "auth/forgotPassword",
  async (email, { rejectWithValue }) => {
    const portal = getCurrentBrowserPortal();
    try {
      return await authService.forgotPassword({ email });
    } catch (error) {
      return rejectWithValue({
        portal,
        message: getErrorMessage(error, "Unable to generate password reset link"),
      });
    }
  },
);

export const resetPassword = createAsyncThunk(
  "auth/resetPassword",
  async ({ token, password, confirmPassword }, { rejectWithValue }) => {
    const portal = getCurrentBrowserPortal();
    try {
      return await authService.resetPassword(token, {
        password,
        confirmPassword,
      });
    } catch (error) {
      return rejectWithValue({
        portal,
        message: getErrorMessage(error, "Password reset failed"),
      });
    }
  },
);

// =========================
// Get Current User
// =========================

export const getCurrentUser = createAsyncThunk(
  "auth/getCurrentUser",
  async (portalArg, { rejectWithValue }) => {
    const portal = resolveThunkPortal(portalArg);
    try {
      const response = await authService.getCurrentUser(portal);
      const user = response?.data ?? response;
      if (user) {
        const currentToken = readPortalSession(portal)?.accessToken;
        if (currentToken) {
          writePortalSession(portal, { accessToken: currentToken, user });
          setPortalAccessToken(portal, currentToken, user);
        }
      }
      return { ...response, _portal: portal };
    } catch (error) {
      clearPortalAccessState(portal);
      return rejectWithValue({
        portal,
        message: getErrorMessage(error, "Unable to get current user"),
      });
    }
  },
);

// =========================
// Update Customer Profile
// =========================

export const updateProfile = createAsyncThunk(
  "auth/updateProfile",
  async (userData, { rejectWithValue }) => {
    try {
      const response = await userService.updateProfile(userData);
      return response;
    } catch (error) {
      return rejectWithValue({
        portal: AUTH_PORTALS.CUSTOMER,
        message: getErrorMessage(error, "Profile update failed"),
      });
    }
  },
);

// =========================
// Independent Portal Logout
// =========================

export const logout = createAsyncThunk(
  "auth/logout",
  async (portalArg, { rejectWithValue }) => {
    const portal = resolveThunkPortal(portalArg);
    try {
      const response = await authService.logout(portal);
      return { ...response, _portal: portal };
    } catch (error) {
      return rejectWithValue({
        portal,
        message: getErrorMessage(error, "Logout failed"),
      });
    } finally {
      clearPortalAccessState(portal);
      broadcastPortalAuthEvent("PORTAL_LOGOUT", portal);
    }
  },
);

const clearSessionSliceState = (session) => {
  session.loading = false;
  session.initializing = false;
  session.hydrated = true;
  session.updatingProfile = false;
  session.user = null;
  session.accessToken = null;
  session.isAuthenticated = false;
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearError: (state, action) => {
      const portal = resolveThunkPortal(action.payload);
      if (state.sessions[portal]) {
        state.sessions[portal].error = null;
      }
    },

    syncPortalSession: (state, action) => {
      const { portal: rawPortal, user, accessToken } = action.payload || {};
      const portal = resolveThunkPortal(rawPortal || roleToPortal(user?.role));
      const target = state.sessions[portal];
      if (!target) return;

      if (user) {
        target.user = user;
      }
      if (accessToken) {
        target.accessToken = accessToken;
        target.isAuthenticated = true;
      }
      target.hydrated = true;
      target.initializing = false;
      target.error = null;

      if (target.accessToken && target.user) {
        setPortalAccessToken(portal, target.accessToken, target.user);
        writePortalSession(portal, {
          accessToken: target.accessToken,
          user: target.user,
        });
      }
    },

    clearPortalAuth: (state, action) => {
      const portal = resolveThunkPortal(action.payload);
      const target = state.sessions[portal];
      if (!target) return;
      clearSessionSliceState(target);
      target.error = null;
      clearPortalAccessState(portal);
    },

    setCredentials: (state, action) => {
      const { portal: rawPortal, user, accessToken } = action.payload || {};
      const portal = resolveThunkPortal(rawPortal || roleToPortal(user?.role));
      const target = state.sessions[portal];
      if (!target) return;

      target.user = user || null;
      target.accessToken = accessToken || null;
      target.isAuthenticated = Boolean(accessToken && user);
      target.hydrated = true;

      if (accessToken && user) {
        setPortalAccessToken(portal, accessToken, user);
        writePortalSession(portal, { accessToken, user });
      }
    },

    updateUser: (state, action) => {
      const payload = action.payload || {};
      const explicitPortal = normalizePortal(payload._portal || payload.portal);
      const portal = explicitPortal || getCurrentBrowserPortal();
      const target = state.sessions[portal];
      if (!target || !target.user) return;

      const nextUserData = { ...payload };
      delete nextUserData._portal;
      delete nextUserData.portal;

      target.user = {
        ...target.user,
        ...nextUserData,
      };

      const token = target.accessToken || readPortalSession(portal)?.accessToken;
      if (token) {
        writePortalSession(portal, { accessToken: token, user: target.user });
      }
    },
  },

  extraReducers: (builder) => {
    builder
      // Restore / Verify Portal Session
      .addCase(restorePortalSession.pending, (state, action) => {
        const portal = resolveThunkPortal(action.meta.arg);
        const target = state.sessions[portal];
        if (!target) return;
        if (!target.isAuthenticated) {
          target.initializing = true;
        }
        target.error = null;
      })
      .addCase(restorePortalSession.fulfilled, (state, action) => {
        const { portal, user, accessToken } = action.payload;
        const target = state.sessions[portal];
        if (!target) return;
        target.initializing = false;
        target.hydrated = true;
        target.user = user;
        target.accessToken = accessToken;
        target.isAuthenticated = Boolean(user && accessToken);
        target.error = null;
      })
      .addCase(restorePortalSession.rejected, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?.portal || action.meta.arg,
        );
        const target = state.sessions[portal];
        if (!target) return;
        clearSessionSliceState(target);
        target.error = null;
      })

      // Login
      .addCase(login.pending, (state, action) => {
        const portal = resolveThunkPortal(
          action.meta.arg?.portal || action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = true;
        target.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?._portal ||
            action.meta.arg?.portal ||
            action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;

        const data = action.payload?.data ?? action.payload;
        target.loading = false;
        target.initializing = false;
        target.hydrated = true;
        target.error = null;
        target.user = data?.user || null;
        target.accessToken = data?.accessToken || null;
        target.isAuthenticated = Boolean(data?.user && data?.accessToken);
      })
      .addCase(login.rejected, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?.portal ||
            action.meta.arg?.portal ||
            action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = false;
        target.error =
          typeof action.payload === "string"
            ? action.payload
            : action.payload?.message || "Login failed";
      })

      // Register
      .addCase(register.pending, (state, action) => {
        const portal = resolveThunkPortal(
          action.meta.arg?.portal || action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = true;
        target.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?._portal ||
            action.meta.arg?.portal ||
            action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;

        const data = action.payload?.data ?? action.payload;
        target.loading = false;
        target.hydrated = true;
        target.error = null;
        if (data?.user && data?.accessToken) {
          target.user = data.user;
          target.accessToken = data.accessToken;
          target.isAuthenticated = true;
        }
      })
      .addCase(register.rejected, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?.portal ||
            action.meta.arg?.portal ||
            action.meta.arg?.role,
        );
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = false;
        target.error = action.payload?.message || "Registration failed";
      })

      // Forgot / Reset password
      .addCase(forgotPassword.pending, (state) => {
        const target = state.sessions[getCurrentBrowserPortal()];
        if (target) {
          target.loading = true;
          target.error = null;
        }
      })
      .addCase(forgotPassword.fulfilled, (state) => {
        const target = state.sessions[getCurrentBrowserPortal()];
        if (target) {
          target.loading = false;
          target.error = null;
        }
      })
      .addCase(forgotPassword.rejected, (state, action) => {
        const portal = resolveThunkPortal(action.payload?.portal);
        const target = state.sessions[portal];
        if (target) {
          target.loading = false;
          target.error = action.payload?.message || "Request failed";
        }
      })

      .addCase(resetPassword.pending, (state) => {
        const target = state.sessions[getCurrentBrowserPortal()];
        if (target) {
          target.loading = true;
          target.error = null;
        }
      })
      .addCase(resetPassword.fulfilled, (state) => {
        const target = state.sessions[getCurrentBrowserPortal()];
        if (target) {
          target.loading = false;
          target.error = null;
        }
      })
      .addCase(resetPassword.rejected, (state, action) => {
        const portal = resolveThunkPortal(action.payload?.portal);
        const target = state.sessions[portal];
        if (target) {
          target.loading = false;
          target.error = action.payload?.message || "Password reset failed";
        }
      })

      // Get Current User
      .addCase(getCurrentUser.pending, (state, action) => {
        const portal = resolveThunkPortal(action.meta.arg);
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = true;
        target.error = null;
      })
      .addCase(getCurrentUser.fulfilled, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?._portal || action.meta.arg,
        );
        const target = state.sessions[portal];
        if (!target) return;

        const currentUser = action.payload?.data;
        target.loading = false;
        target.hydrated = true;
        target.error = null;
        if (currentUser) {
          target.user = currentUser;
        }
        target.isAuthenticated = Boolean(target.accessToken && target.user);
      })
      .addCase(getCurrentUser.rejected, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?.portal || action.meta.arg,
        );
        const target = state.sessions[portal];
        if (!target) return;
        clearSessionSliceState(target);
        target.error = action.payload?.message || "Unable to get current user";
        clearPortalSession(portal);
      })

      // Update Customer Profile
      .addCase(updateProfile.pending, (state) => {
        state.sessions.customer.updatingProfile = true;
        state.sessions.customer.error = null;
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        const target = state.sessions.customer;
        target.updatingProfile = false;
        target.error = null;
        const updatedUser = action.payload?.data;
        if (updatedUser) {
          target.user = { ...target.user, ...updatedUser };
          const token = target.accessToken || readPortalSession("customer")?.accessToken;
          if (token) {
            writePortalSession("customer", {
              accessToken: token,
              user: target.user,
            });
          }
        }
      })
      .addCase(updateProfile.rejected, (state, action) => {
        state.sessions.customer.updatingProfile = false;
        state.sessions.customer.error =
          action.payload?.message || "Profile update failed";
      })

      // Logout (strictly scoped to single portal!)
      .addCase(logout.pending, (state, action) => {
        const portal = resolveThunkPortal(action.meta.arg);
        const target = state.sessions[portal];
        if (!target) return;
        target.loading = true;
        target.error = null;
      })
      .addCase(logout.fulfilled, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?._portal || action.meta.arg,
        );
        const target = state.sessions[portal];
        if (!target) return;
        clearSessionSliceState(target);
        target.error = null;
      })
      .addCase(logout.rejected, (state, action) => {
        const portal = resolveThunkPortal(
          action.payload?.portal || action.meta.arg,
        );
        const target = state.sessions[portal];
        if (!target) return;
        clearSessionSliceState(target);
        target.error = action.payload?.message || "Logout failed";
      });
  },
});

export const selectPortalSession = (state, portal = AUTH_PORTALS.CUSTOMER) => {
  const target = normalizePortal(portal) || AUTH_PORTALS.CUSTOMER;
  return state?.auth?.sessions?.[target] || state?.auth?.sessions?.customer;
};

export const {
  clearError,
  syncPortalSession,
  clearPortalAuth,
  setCredentials,
  updateUser,
} = authSlice.actions;

export default authSlice.reducer;
