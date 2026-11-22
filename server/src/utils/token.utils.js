import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const AUTH_PORTALS = Object.freeze({
  ADMIN: 'admin',
  VENDOR: 'vendor',
  CUSTOMER: 'customer',
});

export const REFRESH_COOKIE_NAMES = Object.freeze({
  admin: 'ss_admin_rt',
  vendor: 'ss_vendor_rt',
  customer: 'ss_customer_rt',
});

const DURATION_MULTIPLIERS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};

export const parseDurationToMs = (duration, fallbackMs = 7 * 24 * 60 * 60 * 1000) => {
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
    return duration * 1000;
  }
  const str = String(duration || '').trim();
  const match = str.match(/^(\d+)\s*([smhdw])?$/i);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  return amount * (DURATION_MULTIPLIERS[unit] || 1000);
};

export const normalizePortal = (rawPortal) => {
  if (!rawPortal) return null;
  const clean = String(rawPortal)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (['admin', 'super_admin', 'superadmin'].includes(clean)) {
    return AUTH_PORTALS.ADMIN;
  }
  if (['vendor', 'seller'].includes(clean)) {
    return AUTH_PORTALS.VENDOR;
  }
  if (['customer', 'user', 'buyer'].includes(clean)) {
    return AUTH_PORTALS.CUSTOMER;
  }
  return null;
};

export const roleToPortal = (role) =>
  normalizePortal(role) || AUTH_PORTALS.CUSTOMER;

export const getRefreshCookieName = (portal) => {
  const normalized = normalizePortal(portal) || AUTH_PORTALS.CUSTOMER;
  return REFRESH_COOKIE_NAMES[normalized];
};

const isCrossOriginRequest = (req) => {
  const origin = req?.headers?.origin;
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost !== String(host).toLowerCase();
  } catch {
    return false;
  }
};

export const getRefreshCookieOptions = (req = null) => {
  const isProd = env.NODE_ENV === 'production';
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = Boolean(req?.secure || forwardedProto === 'https');

  let secure = isProd || isHttps;
  if (env.COOKIE_SECURE === 'true') secure = true;
  if (env.COOKIE_SECURE === 'false') secure = false;

  let sameSite = env.COOKIE_SAME_SITE
    ? String(env.COOKIE_SAME_SITE).trim().toLowerCase()
    : secure && isCrossOriginRequest(req)
      ? 'none'
      : 'lax';

  // Browsers reject SameSite=None over plain HTTP (non-secure) cookies
  if (sameSite === 'none' && !secure) {
    sameSite = 'lax';
  }

  const options = {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000),
  };

  if (env.COOKIE_DOMAIN && String(env.COOKIE_DOMAIN).trim()) {
    options.domain = String(env.COOKIE_DOMAIN).trim();
  }

  return options;
};

export const getClearRefreshCookieOptions = (req = null) => {
  const opts = getRefreshCookieOptions(req);
  const clearOpts = {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
  };
  if (opts.domain) {
    clearOpts.domain = opts.domain;
  }
  return clearOpts;
};

export const generateAccessToken = (payload) => {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN || '15m',
  });
};

export const generateRefreshToken = (payload) => {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
};

export const verifyRefreshToken = (token) => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
};
