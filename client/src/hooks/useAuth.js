import { useDispatch, useSelector } from "react-redux";
import { useCallback, useContext } from "react";
import { UNSAFE_LocationContext } from "react-router-dom";

import {
  login,
  logout,
  register,
  getCurrentUser,
  restorePortalSession,
  updateProfile,
  forgotPassword,
  resetPassword,
  updateUser,
  clearError,
  selectPortalSession,
} from "../store/slices/authSlice";
import {
  getCurrentBrowserPortal,
  getPortalFromPathname,
  normalizePortal,
} from "../utils/authSession";

export const useAuth = (portalOverride = null) => {
  const dispatch = useDispatch();
  const locationCtx = useContext(UNSAFE_LocationContext);

  const activePortal =
    normalizePortal(portalOverride) ||
    (locationCtx?.location
      ? getPortalFromPathname(
          locationCtx.location.pathname,
          locationCtx.location.search,
        )
      : getCurrentBrowserPortal());

  const session = useSelector((state) =>
    selectPortalSession(state, activePortal),
  );

  const {
    user = null,
    isAuthenticated = false,
    loading = false,
    initializing = false,
    hydrated = false,
    updatingProfile = false,
    error = null,
    accessToken = null,
  } = session || {};

  const handleLogin = useCallback(
    (credentials) => {
      const targetPortal =
        normalizePortal(credentials?.portal || credentials?.role) ||
        activePortal;
      return dispatch(login({ ...credentials, portal: targetPortal }));
    },
    [dispatch, activePortal],
  );

  const handleRegister = useCallback(
    (userData) => {
      const targetPortal =
        normalizePortal(userData?.portal || userData?.role) || activePortal;
      return dispatch(register({ ...userData, portal: targetPortal }));
    },
    [dispatch, activePortal],
  );

  const handleLogout = useCallback(
    (targetPortal = activePortal) => {
      return dispatch(logout(normalizePortal(targetPortal) || activePortal));
    },
    [dispatch, activePortal],
  );

  const handleGetCurrentUser = useCallback(
    (targetPortal = activePortal) => {
      return dispatch(
        getCurrentUser(normalizePortal(targetPortal) || activePortal),
      );
    },
    [dispatch, activePortal],
  );

  const handleRestoreSession = useCallback(
    (targetPortal = activePortal) => {
      return dispatch(
        restorePortalSession(normalizePortal(targetPortal) || activePortal),
      );
    },
    [dispatch, activePortal],
  );

  const handleUpdateProfile = useCallback(
    (userData) => {
      return dispatch(updateProfile(userData));
    },
    [dispatch],
  );

  const handleUpdateUser = useCallback(
    (userData) => {
      return dispatch(updateUser({ ...userData, _portal: activePortal }));
    },
    [dispatch, activePortal],
  );

  const handleForgotPassword = useCallback(
    (email) => {
      return dispatch(forgotPassword(email)).unwrap();
    },
    [dispatch],
  );

  const handleResetPassword = useCallback(
    ({ token, password, confirmPassword }) => {
      return dispatch(
        resetPassword({
          token,
          password,
          confirmPassword,
        }),
      ).unwrap();
    },
    [dispatch],
  );

  const handleClearError = useCallback(
    (targetPortal = activePortal) => {
      return dispatch(clearError(targetPortal));
    },
    [dispatch, activePortal],
  );

  return {
    portal: activePortal,
    user,
    isAuthenticated,
    loading,
    initializing,
    hydrated,
    updatingProfile,
    error,
    accessToken,

    login: handleLogin,
    register: handleRegister,
    logout: handleLogout,
    getCurrentUser: handleGetCurrentUser,
    restoreSession: handleRestoreSession,
    updateProfile: handleUpdateProfile,
    updateUser: handleUpdateUser,
    clearError: handleClearError,

    forgotPassword: handleForgotPassword,
    resetPassword: handleResetPassword,

    role: user?.role || null,
    userId: user?._id || user?.id || null,
    username: user?.username || null,
    email: user?.email || null,
    fullName: user?.fullName || null,
    phone: user?.phone || null,
    avatar: user?.avatar || null,
    avatarUrl: user?.avatar?.url || null,
    isVerified: user?.isVerified || false,
    isBlocked: user?.isBlocked || false,
  };
};

export default useAuth;
