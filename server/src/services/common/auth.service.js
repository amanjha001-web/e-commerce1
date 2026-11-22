import crypto from 'crypto';
import mongoose from 'mongoose';
import { User } from '../../models/User.model.js';
import { AuthSession } from '../../models/AuthSession.model.js';
import { ApiError } from '../../utils/apiError.js';
import {
  hashPassword,
  comparePassword,
  generateOtp,
  generateRandomToken,
  hashToken,
} from '../../utils/crypto.utils.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  normalizePortal,
  roleToPortal,
  parseDurationToMs,
} from '../../utils/token.utils.js';
import { sanitizeUser } from '../../utils/helpers.js';
import { sendOtpEmail, sendWelcomeEmail, sendPasswordResetEmail } from '../../integrations/email/email.client.js';
import { verifyGoogleIdToken } from '../../integrations/google/google.client.js';
import { env } from '../../config/env.js';
import { ROLES } from '../../constants/roles.constant.js';
import { notificationService } from './notification.service.js';

const isSessionModelQueryable = (method = 'findOne') =>
  mongoose.connection?.readyState === 1 || Boolean(AuthSession?.[method]?.mock);

const buildSessionExpiry = () =>
  new Date(
    Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000)
  );

const verifyPortalAuthorization = (userRole, requestedScope) => {
  if (!requestedScope) return;
  const expectedPortal = normalizePortal(requestedScope);
  if (!expectedPortal) {
    throw ApiError.forbidden(`Access denied: Invalid login portal '${requestedScope}'`);
  }
  const actualPortal = roleToPortal(userRole);
  if (actualPortal !== expectedPortal) {
    throw ApiError.forbidden(
      `Access denied: You do not have permission to log in through the ${expectedPortal} portal`
    );
  }
};

export class AuthService {
  async issuePortalSessionTokens(user, meta = {}) {
    const portal = roleToPortal(user.role);
    const sessionId = crypto.randomBytes(16).toString('hex');
    const tokenFamily = crypto.randomBytes(12).toString('hex');
    const tokenJti = crypto.randomBytes(8).toString('hex');

    const accessToken = generateAccessToken({
      id: user._id,
      role: user.role,
      sid: sessionId,
      portal,
    });
    const refreshToken = generateRefreshToken({
      id: user._id,
      role: user.role,
      sid: sessionId,
      portal,
      jti: tokenJti,
    });

    const refreshTokenHash = hashToken(refreshToken);

    if (isSessionModelQueryable('create')) {
      await AuthSession.create({
        sessionId,
        userId: user._id,
        portal,
        role: user.role,
        tokenFamily,
        refreshTokenHash,
        userAgent: String(meta.userAgent || '').slice(0, 300),
        ipAddress: String(meta.ipAddress || '').slice(0, 64),
        expiresAt: buildSessionExpiry(),
        lastUsedAt: new Date(),
      });
    }

    return { accessToken, refreshToken, portal, sessionId };
  }

  async revokeAllUserSessions(userId, reason = 'security_revocation', excludeSessionId = null) {
    if (!userId) return;
    if (isSessionModelQueryable('updateMany')) {
      const filter = {
        userId,
        isRevoked: false,
        ...(excludeSessionId ? { sessionId: { $ne: excludeSessionId } } : {}),
      };
      await AuthSession.updateMany(filter, {
        $set: {
          isRevoked: true,
          revokedAt: new Date(),
          revokedReason: reason,
        },
      }).catch(() => {});
    }
    await User.findByIdAndUpdate(userId, { refreshToken: null }).catch(() => {});
  }

  async register(payload, meta = {}) {
    const name = payload.fullName || payload.name;
    const { email, password, phone, username, role, portal } = payload;
    const confirmPassword = payload.confirmPassword ?? payload.conformPassword;

    if (confirmPassword !== undefined && confirmPassword !== null && confirmPassword !== '') {
      if (password !== confirmPassword) {
        throw ApiError.badRequest('Passwords do not match');
      }
    }

    if (!name) {
      throw ApiError.badRequest('Full name is required');
    }

    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      throw ApiError.conflict('Email is already registered');
    }

    if (username) {
      const existingUsername = await User.findOne({ username: username.toLowerCase() });
      if (existingUsername) {
        throw ApiError.conflict('Username is already taken');
      }
    }

    const hashedPassword = await hashPassword(password);
    const otp = generateOtp(6);
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    let assignedRole = ROLES.USER;
    const requestedScope = role || portal;
    if (requestedScope) {
      const normalizedScope = normalizePortal(requestedScope);
      if (normalizedScope === 'vendor') {
        assignedRole = ROLES.VENDOR;
      } else if (normalizedScope === 'customer') {
        assignedRole = ROLES.USER;
      }
    }

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      username: username ? username.toLowerCase() : undefined,
      password: hashedPassword,
      phone: phone || '',
      role: assignedRole,
      otp,
      otpExpires,
      isEmailVerified: false,
    });

    // Send verification OTP asynchronously
    sendOtpEmail(user.email, user.name, otp).catch(() => {});
    sendWelcomeEmail(user.email, user.name).catch(() => {});

    const tokens = await this.issuePortalSessionTokens(user, meta);
    user.refreshToken = hashToken(tokens.refreshToken);
    await user.save();

    notificationService
      .createNotification({
        userId: user._id,
        title: 'Welcome to ShopSphere!',
        message: `Hi ${user.name}, welcome to ShopSphere. Explore curated products and exclusive deals.`,
        type: 'system',
        link: tokens.portal === 'vendor' ? '/vendor' : '/products',
      })
      .catch(() => {});

    return {
      user: sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      portal: tokens.portal,
      sessionId: tokens.sessionId,
    };
  }

  async login({ email, password, role, portal }, meta = {}) {
    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+password +refreshToken')
      .populate('vendorId');

    if (!user) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Your account has been deactivated. Please contact support.');
    }

    if (!user.password) {
      throw ApiError.badRequest('This account was registered via Google. Please log in with Google.');
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    const requestedScope = portal || role;
    verifyPortalAuthorization(user.role, requestedScope);

    const tokens = await this.issuePortalSessionTokens(user, meta);

    user.lastLogin = new Date();
    user.name = user.name || user.fullName || user.username || 'User';
    user.fullName = user.fullName || user.name;
    await user.save({ validateModifiedOnly: true });

    return {
      user: sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      portal: tokens.portal,
      sessionId: tokens.sessionId,
    };
  }

  async logout({ userId = null, sessionId = null, refreshToken = null, portal = null } = {}) {
    const expectedPortal = normalizePortal(portal);
    let targetSessionId = sessionId;
    let targetUserId = userId;

    if (refreshToken) {
      try {
        const decoded = verifyRefreshToken(refreshToken);
        const tokenPortal = decoded.portal || roleToPortal(decoded.role);
        if (!expectedPortal || tokenPortal === expectedPortal) {
          targetSessionId = targetSessionId || decoded.sid || null;
          targetUserId = targetUserId || decoded.id || null;
        }
      } catch {
        // Ignore expired/invalid cookie during logout so cookie clearing succeeds cleanly
      }
    }

    if (targetSessionId && isSessionModelQueryable('findOneAndUpdate')) {
      const filter = { sessionId: targetSessionId };
      if (expectedPortal) filter.portal = expectedPortal;
      await AuthSession.findOneAndUpdate(filter, {
        $set: {
          isRevoked: true,
          revokedAt: new Date(),
          revokedReason: 'logout',
        },
      }).catch(() => {});
    } else if (targetUserId && !targetSessionId) {
      // Legacy fallback only when no sessionId exists
      await User.findByIdAndUpdate(targetUserId, { refreshToken: null }).catch(() => {});
    }

    return { message: 'Logged out successfully', portal: expectedPortal };
  }

  async refreshToken(oldRefreshToken, expectedPortal = null, meta = {}) {
    if (!oldRefreshToken) {
      throw ApiError.unauthorized('Refresh token is required');
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(oldRefreshToken);
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const cleanExpectedPortal = normalizePortal(expectedPortal);
    const tokenPortal = decoded.portal ? normalizePortal(decoded.portal) : null;

    if (cleanExpectedPortal && tokenPortal && tokenPortal !== cleanExpectedPortal) {
      throw ApiError.unauthorized('Refresh token does not belong to this portal session');
    }

    const user = await User.findById(decoded.id)
      .select('+refreshToken')
      .populate('vendorId');

    if (!user || !user.isActive) {
      throw ApiError.unauthorized('User not found or deactivated');
    }

    const actualPortal = roleToPortal(user.role);
    if (cleanExpectedPortal && actualPortal !== cleanExpectedPortal) {
      throw ApiError.forbidden('Account role does not match requested portal session');
    }
    if (tokenPortal && actualPortal !== tokenPortal) {
      throw ApiError.unauthorized('Session role mismatch. Please log in again.');
    }

    // Tracked session rotation & reuse detection
    if (decoded.sid && isSessionModelQueryable('findOne')) {
      let query = AuthSession.findOne({ sessionId: decoded.sid });
      if (typeof query?.select === 'function') {
        query = query.select('+refreshTokenHash');
      }
      const session = await query;

      if (!session || session.isRevoked || (session.expiresAt && session.expiresAt <= new Date())) {
        throw ApiError.unauthorized('Session has expired or been revoked. Please log in again.');
      }

      if (String(session.userId) !== String(user._id)) {
        throw ApiError.unauthorized('Invalid session ownership');
      }

      const incomingHash = hashToken(oldRefreshToken);
      if (session.refreshTokenHash !== incomingHash) {
        // Refresh token reuse detected on this session -> revoke this compromised session only
        session.isRevoked = true;
        session.revokedAt = new Date();
        session.revokedReason = 'refresh_token_reuse';
        await session.save();
        throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.');
      }

      const nextJti = crypto.randomBytes(8).toString('hex');
      const newAccessToken = generateAccessToken({
        id: user._id,
        role: user.role,
        sid: session.sessionId,
        portal: actualPortal,
      });
      const newRefreshToken = generateRefreshToken({
        id: user._id,
        role: user.role,
        sid: session.sessionId,
        portal: actualPortal,
        jti: nextJti,
      });

      session.refreshTokenHash = hashToken(newRefreshToken);
      session.role = user.role;
      session.lastUsedAt = new Date();
      session.expiresAt = buildSessionExpiry();
      if (meta.userAgent) session.userAgent = String(meta.userAgent).slice(0, 300);
      if (meta.ipAddress) session.ipAddress = String(meta.ipAddress).slice(0, 64);
      await session.save();

      return {
        user: sanitizeUser(user),
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        portal: actualPortal,
        sessionId: session.sessionId,
      };
    }

    // Legacy fallback for tokens minted without sid
    const legacyHash = hashToken(oldRefreshToken);
    if (user.refreshToken !== oldRefreshToken && user.refreshToken !== legacyHash) {
      user.refreshToken = null;
      await user.save();
      throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.');
    }

    const rotated = await this.issuePortalSessionTokens(user, meta);
    user.refreshToken = hashToken(rotated.refreshToken);
    await user.save();

    return {
      user: sanitizeUser(user),
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      portal: actualPortal,
      sessionId: rotated.sessionId,
    };
  }

  async getCurrentUser(userId) {
    const user = await User.findById(userId).populate('vendorId');
    if (!user) {
      throw ApiError.notFound('User not found');
    }
    return sanitizeUser(user);
  }

  async getActiveSessions(userId, portal = null) {
    if (!isSessionModelQueryable('find')) return [];
    const filter = {
      userId,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
      ...(portal ? { portal: normalizePortal(portal) } : {}),
    };
    return AuthSession.find(filter).sort({ lastUsedAt: -1 }).lean();
  }

  async sendVerificationOTP(email) {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      throw ApiError.notFound('No user found with this email');
    }

    const otp = generateOtp(6);
    user.otp = otp;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    await sendOtpEmail(user.email, user.name, otp);
    return { message: 'Verification OTP sent successfully' };
  }

  async verifyOTP({ email, otp }) {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+otp +otpExpires');
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (!user.otp || !user.otpExpires || user.otp !== otp || user.otpExpires < new Date()) {
      throw ApiError.badRequest('Invalid or expired OTP');
    }

    user.otp = undefined;
    user.otpExpires = undefined;
    user.isEmailVerified = true;
    await user.save();

    return { message: 'Email verified successfully', isEmailVerified: true };
  }

  async forgotPassword(email) {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Avoid revealing user existence
      return { message: 'If an account with that email exists, a password reset link has been sent.' };
    }

    const rawToken = generateRandomToken(32);
    user.passwordResetToken = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
    await user.save();

    const resetUrl = `${env.CLIENT_URL}/reset-password/${rawToken}`;
    await sendPasswordResetEmail(user.email, user.name, resetUrl);

    return { message: 'Password reset instructions sent to your email.' };
  }

  async resetPassword(token, newPassword) {
    const hashed = hashToken(token);
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: new Date() },
    });

    if (!user) {
      throw ApiError.badRequest('Password reset token is invalid or has expired.');
    }

    user.password = await hashPassword(newPassword);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.refreshToken = null;
    await user.save();

    await this.revokeAllUserSessions(user._id, 'password_reset');

    return { message: 'Password reset successful. Please log in with your new password.' };
  }

  async changePassword(userId, { currentPassword, newPassword }, currentSessionId = null) {
    const user = await User.findById(userId).select('+password');
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    const isMatch = await comparePassword(currentPassword, user.password);
    if (!isMatch) {
      throw ApiError.badRequest('Incorrect current password.');
    }

    user.password = await hashPassword(newPassword);
    await user.save();

    await this.revokeAllUserSessions(user._id, 'password_change', currentSessionId);

    return { message: 'Password changed successfully.' };
  }

  async googleLogin({ token, idToken, credential, portal, role }, meta = {}) {
    const googleToken = token || idToken || credential;
    if (!googleToken) {
      throw ApiError.badRequest('Google ID token is required');
    }

    const payload = await verifyGoogleIdToken(googleToken);
    let user = await User.findOne({
      $or: [{ googleId: payload.sub }, { email: payload.email.toLowerCase() }],
    }).populate('vendorId');

    if (!user) {
      user = await User.create({
        name: payload.name || 'Google User',
        email: payload.email.toLowerCase(),
        googleId: payload.sub,
        avatar: { url: payload.picture || '' },
        isEmailVerified: true,
        role: ROLES.USER,
      });
    } else if (!user.googleId) {
      user.googleId = payload.sub;
      user.isEmailVerified = true;
      if (!user.avatar?.url && payload.picture) {
        user.avatar = { url: payload.picture };
      }
      await user.save();
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Your account has been deactivated. Please contact support.');
    }

    verifyPortalAuthorization(user.role, portal || role);

    const tokens = await this.issuePortalSessionTokens(user, meta);
    user.lastLogin = new Date();
    user.name = user.name || user.fullName || user.username || 'User';
    user.fullName = user.fullName || user.name;
    await user.save({ validateModifiedOnly: true });

    return {
      user: sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      portal: tokens.portal,
      sessionId: tokens.sessionId,
    };
  }

  async checkUsername(username) {
    const exists = await User.findOne({ username: username.toLowerCase() });
    return { available: !exists };
  }

  async checkEmail(email) {
    const exists = await User.findOne({ email: email.toLowerCase() });
    return { available: !exists };
  }
}

export const authService = new AuthService();
export default authService;
