import { authService } from '../../services/common/auth.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import {
  AUTH_PORTALS,
  getClearRefreshCookieOptions,
  getRefreshCookieName,
  getRefreshCookieOptions,
  normalizePortal,
  roleToPortal,
} from '../../utils/token.utils.js';

const extractRequestMeta = (req) => ({
  userAgent: req.headers?.['user-agent'] || '',
  ipAddress: req.ip || req.socket?.remoteAddress || '',
});

const resolveRequestPortal = (req) =>
  normalizePortal(
    req.body?.portal ||
      req.query?.portal ||
      req.headers?.['x-auth-portal'] ||
      req.body?.role ||
      req.authPortal ||
      (req.user?.role ? roleToPortal(req.user.role) : null)
  );

const findPortalRefreshCookie = (cookies = {}) => {
  for (const portal of Object.values(AUTH_PORTALS)) {
    const cookieName = getRefreshCookieName(portal);
    if (cookies?.[cookieName]) {
      return { portal, token: cookies[cookieName] };
    }
  }
  return { portal: null, token: null };
};

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, extractRequestMeta(req));

  const cookieName = getRefreshCookieName(result.portal);
  res.cookie(cookieName, result.refreshToken, getRefreshCookieOptions(req));

  return ApiResponse.created(
    res,
    result,
    'Registration successful. Verification code sent to email.'
  );
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, extractRequestMeta(req));

  const cookieName = getRefreshCookieName(result.portal);
  res.cookie(cookieName, result.refreshToken, getRefreshCookieOptions(req));

  return ApiResponse.success(res, result, 'Login successful');
});

export const logout = asyncHandler(async (req, res) => {
  const requestedPortal = resolveRequestPortal(req);
  const targetPortal = requestedPortal || AUTH_PORTALS.CUSTOMER;
  const portalCookieName = getRefreshCookieName(targetPortal);
  const refreshToken =
    req.cookies?.[portalCookieName] ||
    req.body?.refreshToken ||
    (!requestedPortal ? req.cookies?.refreshToken : null);

  await authService.logout({
    userId: req.user?._id || null,
    sessionId: req.authSessionId || null,
    refreshToken,
    portal: requestedPortal || (req.user?.role ? roleToPortal(req.user.role) : null),
  });

  const clearOptions = getClearRefreshCookieOptions(req);
  res.clearCookie(portalCookieName, clearOptions);

  // Only clear legacy shared cookies if no isolated portal was requested or logging out legacy cookie
  if (!requestedPortal || req.cookies?.refreshToken) {
    res.clearCookie('refreshToken', clearOptions);
    res.clearCookie('accessToken', clearOptions);
  }

  return ApiResponse.success(res, { portal: targetPortal }, 'Logged out successfully');
});

export const refreshToken = asyncHandler(async (req, res) => {
  let requestedPortal = resolveRequestPortal(req);
  let token = null;

  if (requestedPortal) {
    const cookieName = getRefreshCookieName(requestedPortal);
    token = req.cookies?.[cookieName] || req.body?.refreshToken || null;
  } else if (req.body?.refreshToken) {
    token = req.body.refreshToken;
  } else if (req.cookies?.refreshToken) {
    token = req.cookies.refreshToken;
  } else {
    const fallback = findPortalRefreshCookie(req.cookies);
    requestedPortal = fallback.portal;
    token = fallback.token;
  }

  const result = await authService.refreshToken(
    token,
    requestedPortal,
    extractRequestMeta(req)
  );

  const cookieName = getRefreshCookieName(result.portal);
  res.cookie(cookieName, result.refreshToken, getRefreshCookieOptions(req));

  return ApiResponse.success(res, result, 'Token refreshed successfully');
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user._id);
  return ApiResponse.success(res, user, 'Current user retrieved');
});

export const getActiveSessions = asyncHandler(async (req, res) => {
  const requestedPortal = resolveRequestPortal(req);
  const sessions = await authService.getActiveSessions(req.user._id, requestedPortal);
  return ApiResponse.success(res, { sessions }, 'Active sessions retrieved');
});

export const sendVerificationOTP = asyncHandler(async (req, res) => {
  const result = await authService.sendVerificationOTP(req.body.email);
  return ApiResponse.success(res, result, result.message);
});

export const verifyOTP = asyncHandler(async (req, res) => {
  const result = await authService.verifyOTP(req.body);
  return ApiResponse.success(res, result, result.message);
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const result = await authService.verifyOTP(req.body);
  return ApiResponse.success(res, result, result.message);
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body.email);
  return ApiResponse.success(res, result, result.message);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;
  const result = await authService.resetPassword(token, password);
  return ApiResponse.success(res, result, result.message);
});

export const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(
    req.user._id,
    req.body,
    req.authSessionId || null
  );
  return ApiResponse.success(res, result, result.message);
});

export const googleLogin = asyncHandler(async (req, res) => {
  const result = await authService.googleLogin(req.body, extractRequestMeta(req));

  const cookieName = getRefreshCookieName(result.portal);
  res.cookie(cookieName, result.refreshToken, getRefreshCookieOptions(req));

  return ApiResponse.success(res, result, 'Google login successful');
});

export const checkUsername = asyncHandler(async (req, res) => {
  const result = await authService.checkUsername(req.params.username);
  return ApiResponse.success(res, result, 'Username availability checked');
});

export const checkEmail = asyncHandler(async (req, res) => {
  const result = await authService.checkEmail(req.params.email);
  return ApiResponse.success(res, result, 'Email availability checked');
});
