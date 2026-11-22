import mongoose from 'mongoose';
import { verifyAccessToken, normalizePortal, roleToPortal } from '../utils/token.utils.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { User } from '../models/User.model.js';
import { AuthSession } from '../models/AuthSession.model.js';

const isSessionLookupActive = () =>
  mongoose.connection?.readyState === 1 || Boolean(AuthSession.findOne?.mock);

const extractBearerOrCookieToken = (req) => {
  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  if (req.cookies?.accessToken) {
    return req.cookies.accessToken;
  }
  return null;
};

export const verifyAccessContext = async (token, req = null) => {
  const decoded = verifyAccessToken(token);
  const user = await User.findById(decoded.id || decoded._id).populate('vendorId');

  if (!user) {
    throw ApiError.unauthorized('User associated with token no longer exists.');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('Your account has been deactivated. Please contact support.');
  }

  const userPortal = roleToPortal(user.role);
  const tokenPortal = decoded.portal ? normalizePortal(decoded.portal) : null;

  if (tokenPortal && tokenPortal !== userPortal) {
    throw ApiError.unauthorized('Session role is no longer valid. Please log in again.');
  }

  // Optional header enforcement: if frontend specifies intended portal, reject cross-portal token misuse
  const headerPortal = normalizePortal(req?.headers?.['x-auth-portal']);
  if (headerPortal && userPortal !== headerPortal) {
    throw ApiError.forbidden(`Forbidden: Active account cannot access ${headerPortal} session resources.`);
  }

  if (decoded.sid && isSessionLookupActive()) {
    const session = await AuthSession.findOne({ sessionId: decoded.sid });
    if (
      !session ||
      session.isRevoked ||
      String(session.userId) !== String(user._id) ||
      (session.expiresAt && session.expiresAt <= new Date())
    ) {
      throw ApiError.unauthorized('Session has expired or been logged out. Please log in again.');
    }
  }

  return {
    user,
    sessionId: decoded.sid || null,
    portal: tokenPortal || userPortal,
  };
};

export const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractBearerOrCookieToken(req);

  if (!token) {
    throw ApiError.unauthorized('Authentication token required. Please log in.');
  }

  try {
    const ctx = await verifyAccessContext(token, req);
    req.user = ctx.user;
    req.authSessionId = ctx.sessionId;
    req.authPortal = ctx.portal;
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Access token has expired. Please refresh your token.');
    }
    throw ApiError.unauthorized('Invalid authentication token.');
  }
});

// Optional authenticate for public routes / tolerant logout
export const optionalAuthenticate = asyncHandler(async (req, res, next) => {
  const token = extractBearerOrCookieToken(req);

  if (token) {
    try {
      const ctx = await verifyAccessContext(token, req);
      req.user = ctx.user;
      req.authSessionId = ctx.sessionId;
      req.authPortal = ctx.portal;
    } catch {
      // Ignore invalid/expired token on optional auth routes
    }
  }
  next();
});

export default { authenticate, optionalAuthenticate, verifyAccessContext };
