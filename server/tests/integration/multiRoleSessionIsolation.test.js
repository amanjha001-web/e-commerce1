import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { AuthSession } from '../../src/models/AuthSession.model.js';
import { hashPassword } from '../../src/utils/crypto.utils.js';
import {
  getRefreshCookieName,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/utils/token.utils.js';
import { ROLES } from '../../src/constants/roles.constant.js';
import { env } from '../../src/config/env.js';

const createQueryMock = (result) => {
  const query = {
    select: vi.fn(() => query),
    populate: vi.fn(() => query),
    sort: vi.fn(() => query),
    lean: vi.fn(() => query),
    exec: vi.fn(() => Promise.resolve(result)),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return query;
};

const extractCookiesMap = (setCookieHeaders = []) => {
  const jar = {};
  for (const raw of setCookieHeaders) {
    const [pair, ...attrs] = String(raw).split(';').map((s) => s.trim());
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx);
    const val = decodeURIComponent(pair.slice(eqIdx + 1));
    jar[name] = { value: val, attrs, raw };
  }
  return jar;
};

const formatCookieHeader = (jar) =>
  Object.entries(jar)
    .filter(([, entry]) => entry?.value)
    .map(([name, entry]) => `${name}=${encodeURIComponent(entry.value)}`)
    .join('; ');

describe('Production Multi-Role Auth Session Isolation Integration Tests', () => {
  const adminUserId = '507f1f77bcf86cd799439901';
  const vendorUserId = '507f1f77bcf86cd799439902';
  const customerUserId = '507f1f77bcf86cd799439903';

  let usersById = {};
  let sessionsById = {};

  beforeEach(async () => {
    const passwordHash = await hashPassword('StrongPass@123');
    usersById = {
      [adminUserId]: {
        _id: adminUserId,
        name: 'Platform Admin',
        fullName: 'Platform Admin',
        email: 'admin@shopsphere.test',
        password: passwordHash,
        role: ROLES.ADMIN,
        isActive: true,
        lastLogin: null,
        save: vi.fn().mockResolvedValue(true),
      },
      [vendorUserId]: {
        _id: vendorUserId,
        name: 'Seller Owner',
        fullName: 'Seller Owner',
        email: 'vendor@shopsphere.test',
        password: passwordHash,
        role: ROLES.VENDOR,
        isActive: true,
        lastLogin: null,
        save: vi.fn().mockResolvedValue(true),
      },
      [customerUserId]: {
        _id: customerUserId,
        name: 'Shopper One',
        fullName: 'Shopper One',
        email: 'customer@shopsphere.test',
        password: passwordHash,
        role: ROLES.USER,
        isActive: true,
        lastLogin: null,
        save: vi.fn().mockResolvedValue(true),
      },
    };
    sessionsById = {};

    vi.spyOn(User, 'findOne').mockImplementation((query = {}) => {
      const target = Object.values(usersById).find(
        (u) => u.email === query.email
      );
      return createQueryMock(target || null);
    });

    vi.spyOn(User, 'findById').mockImplementation((id) => {
      const target = usersById[String(id)] || null;
      return createQueryMock(target);
    });

    vi.spyOn(User, 'findByIdAndUpdate').mockImplementation(async (id, update) => {
      const u = usersById[String(id)];
      if (u && update) Object.assign(u, update);
      return u || null;
    });

    vi.spyOn(AuthSession, 'create').mockImplementation(async (doc) => {
      const record = {
        ...doc,
        isRevoked: false,
        revokedAt: null,
        revokedReason: '',
        save: vi.fn(async () => {
          sessionsById[record.sessionId] = record;
          return record;
        }),
      };
      sessionsById[record.sessionId] = record;
      return record;
    });

    vi.spyOn(AuthSession, 'findOne').mockImplementation((filter = {}) => {
      const target = sessionsById[filter.sessionId] || null;
      return createQueryMock(target);
    });

    vi.spyOn(AuthSession, 'findOneAndUpdate').mockImplementation(
      async (filter = {}, update = {}) => {
        const target = sessionsById[filter.sessionId];
        if (!target) return null;
        if (filter.portal && target.portal !== filter.portal) return null;
        Object.assign(target, update.$set || update);
        return target;
      }
    );

    vi.spyOn(AuthSession, 'updateMany').mockImplementation(
      async (filter = {}, update = {}) => {
        for (const sess of Object.values(sessionsById)) {
          if (String(sess.userId) !== String(filter.userId)) continue;
          if (filter.sessionId?.$ne && sess.sessionId === filter.sessionId.$ne) continue;
          Object.assign(sess, update.$set || update);
        }
        return { modifiedCount: 1 };
      }
    );

    vi.spyOn(AuthSession, 'find').mockImplementation((filter = {}) => {
      const list = Object.values(sessionsById).filter(
        (s) =>
          String(s.userId) === String(filter.userId) &&
          (!filter.portal || s.portal === filter.portal) &&
          s.isRevoked === false
      );
      return createQueryMock(list);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maintains simultaneous independent Admin, Vendor, and Customer logins, cookies, and isolated logouts', async () => {
    const browserCookies = {};

    // 1. Login Admin -> isolated ss_admin_rt cookie
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@shopsphere.test',
      password: 'StrongPass@123',
      portal: 'admin',
    });
    expect(adminLogin.status).toBe(200);
    const adminAccessToken = adminLogin.body.data.accessToken;
    expect(adminLogin.body.data.portal).toBe('admin');
    Object.assign(browserCookies, extractCookiesMap(adminLogin.headers['set-cookie']));
    expect(browserCookies[getRefreshCookieName('admin')]?.value).toBeTruthy();

    // 2. Login Vendor in same browser -> isolated ss_vendor_rt cookie (does NOT overwrite Admin)
    const vendorLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', formatCookieHeader(browserCookies))
      .send({
        email: 'vendor@shopsphere.test',
        password: 'StrongPass@123',
        portal: 'vendor',
      });
    expect(vendorLogin.status).toBe(200);
    const vendorAccessToken = vendorLogin.body.data.accessToken;
    expect(vendorLogin.body.data.portal).toBe('vendor');
    Object.assign(browserCookies, extractCookiesMap(vendorLogin.headers['set-cookie']));
    expect(browserCookies[getRefreshCookieName('vendor')]?.value).toBeTruthy();
    expect(browserCookies[getRefreshCookieName('admin')]?.value).toBeTruthy();

    // 3. Login Customer in same browser -> isolated ss_customer_rt cookie
    const customerLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', formatCookieHeader(browserCookies))
      .send({
        email: 'customer@shopsphere.test',
        password: 'StrongPass@123',
        portal: 'customer',
      });
    expect(customerLogin.status).toBe(200);
    const customerAccessToken = customerLogin.body.data.accessToken;
    expect(customerLogin.body.data.portal).toBe('customer');
    Object.assign(browserCookies, extractCookiesMap(customerLogin.headers['set-cookie']));

    // Verify all 3 HttpOnly portal cookies coexist simultaneously
    expect(browserCookies.ss_admin_rt?.value).toBeTruthy();
    expect(browserCookies.ss_vendor_rt?.value).toBeTruthy();
    expect(browserCookies.ss_customer_rt?.value).toBeTruthy();
    expect(browserCookies.ss_admin_rt.attrs).toContain('HttpOnly');
    expect(browserCookies.ss_vendor_rt.attrs).toContain('HttpOnly');
    expect(browserCookies.ss_customer_rt.attrs).toContain('HttpOnly');

    // Verify all 3 portals identify the right user on /auth/me simultaneously
    const [meAdmin, meVendor, meCustomer] = await Promise.all([
      request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${adminAccessToken}`)
        .set('X-Auth-Portal', 'admin'),
      request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${vendorAccessToken}`)
        .set('X-Auth-Portal', 'vendor'),
      request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customerAccessToken}`)
        .set('X-Auth-Portal', 'customer'),
    ]);
    expect(meAdmin.status).toBe(200);
    expect(meAdmin.body.data.email).toBe('admin@shopsphere.test');
    expect(meVendor.status).toBe(200);
    expect(meVendor.body.data.email).toBe('vendor@shopsphere.test');
    expect(meCustomer.status).toBe(200);
    expect(meCustomer.body.data.email).toBe('customer@shopsphere.test');

    // 4. Refresh Admin using shared Cookie header -> rotates ONLY ss_admin_rt, leaves Vendor/Customer untouched
    const oldAdminCookie = browserCookies.ss_admin_rt.value;
    const refreshAdmin = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', formatCookieHeader(browserCookies))
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin' });
    expect(refreshAdmin.status).toBe(200);
    expect(refreshAdmin.body.data.portal).toBe('admin');
    expect(refreshAdmin.body.data.user.email).toBe('admin@shopsphere.test');
    const updatedAdminAccess = refreshAdmin.body.data.accessToken;
    Object.assign(browserCookies, extractCookiesMap(refreshAdmin.headers['set-cookie']));
    expect(browserCookies.ss_admin_rt.value).not.toBe(oldAdminCookie);

    // 5. Logout Admin -> clears ONLY ss_admin_rt & revokes ONLY Admin session
    const logoutAdmin = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', formatCookieHeader(browserCookies))
      .set('Authorization', `Bearer ${updatedAdminAccess}`)
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin' });
    expect(logoutAdmin.status).toBe(200);
    const adminClear = extractCookiesMap(logoutAdmin.headers['set-cookie']);
    expect(adminClear.ss_admin_rt?.value).toBe('');
    expect(adminClear.ss_vendor_rt).toBeUndefined();
    expect(adminClear.ss_customer_rt).toBeUndefined();
    browserCookies.ss_admin_rt = { value: '' };

    // Immediately rejects previously valid Admin accessToken (session revoked!)
    const revokedAdminCheck = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${updatedAdminAccess}`);
    expect(revokedAdminCheck.status).toBe(401);

    // Vendor and Customer sessions remain 100% valid & refreshable!
    const refreshVendorAfterAdminLogout = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', formatCookieHeader(browserCookies))
      .set('X-Auth-Portal', 'vendor')
      .send({ portal: 'vendor' });
    expect(refreshVendorAfterAdminLogout.status).toBe(200);
    expect(refreshVendorAfterAdminLogout.body.data.user.email).toBe('vendor@shopsphere.test');
    Object.assign(
      browserCookies,
      extractCookiesMap(refreshVendorAfterAdminLogout.headers['set-cookie'])
    );

    const refreshCustomerAfterAdminLogout = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', formatCookieHeader(browserCookies))
      .set('X-Auth-Portal', 'customer')
      .send({ portal: 'customer' });
    expect(refreshCustomerAfterAdminLogout.status).toBe(200);
    expect(refreshCustomerAfterAdminLogout.body.data.user.email).toBe('customer@shopsphere.test');
    Object.assign(
      browserCookies,
      extractCookiesMap(refreshCustomerAfterAdminLogout.headers['set-cookie'])
    );

    // 6. Logout Vendor -> Customer STILL valid
    const logoutVendor = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', formatCookieHeader(browserCookies))
      .set('Authorization', `Bearer ${refreshVendorAfterAdminLogout.body.data.accessToken}`)
      .send({ portal: 'vendor' });
    expect(logoutVendor.status).toBe(200);
    browserCookies.ss_vendor_rt = { value: '' };

    const checkCustomerStillAlive = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshCustomerAfterAdminLogout.body.data.accessToken}`);
    expect(checkCustomerStillAlive.status).toBe(200);
  });

  it('detects refresh token reuse and revokes ONLY the compromised session while leaving other portals intact', async () => {
    const adminRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@shopsphere.test',
      password: 'StrongPass@123',
      portal: 'admin',
    });
    const vendorRes = await request(app).post('/api/v1/auth/login').send({
      email: 'vendor@shopsphere.test',
      password: 'StrongPass@123',
      portal: 'vendor',
    });

    const stolenAdminRefresh = adminRes.body.data.refreshToken;
    const vendorRefresh = vendorRes.body.data.refreshToken;

    // Legitimate rotation invalidates the previous refresh token hash
    const rotated = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin', refreshToken: stolenAdminRefresh });
    expect(rotated.status).toBe(200);

    // Replay of already-used refresh token -> triggers reuse detection -> 401
    const reuseAttempt = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin', refreshToken: stolenAdminRefresh });
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.message).toContain('reuse detected');

    // Even the newer rotated token in the SAME compromised Admin session is now locked out!
    const blockedAfterReuse = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin', refreshToken: rotated.body.data.refreshToken });
    expect(blockedAfterReuse.status).toBe(401);

    // Vendor session stays completely unaffected!
    const vendorStillWorks = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('X-Auth-Portal', 'vendor')
      .send({ portal: 'vendor', refreshToken: vendorRefresh });
    expect(vendorStillWorks.status).toBe(200);
  });

  it('enforces strict role isolation on backend APIs and rejects cross-portal portal mismatches', async () => {
    const [adminRes, vendorRes, customerRes] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@shopsphere.test',
        password: 'StrongPass@123',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'vendor@shopsphere.test',
        password: 'StrongPass@123',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'customer@shopsphere.test',
        password: 'StrongPass@123',
      }),
    ]);

    const adminToken = adminRes.body.data.accessToken;
    const vendorToken = vendorRes.body.data.accessToken;
    const customerToken = customerRes.body.data.accessToken;

    // Cross-portal login rejection
    const wrongPortalLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'customer@shopsphere.test',
      password: 'StrongPass@123',
      portal: 'admin',
    });
    expect(wrongPortalLogin.status).toBe(403);

    // Cross-portal refresh mismatch rejection
    const crossRefresh = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('X-Auth-Portal', 'admin')
      .send({ portal: 'admin', refreshToken: vendorRes.body.data.refreshToken });
    expect(crossRefresh.status).toBe(401);

    // Strict endpoint RBAC isolation across all 3 roles
    const adminCallingVendor = await request(app)
      .get('/api/v1/vendor/support/tickets')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCallingVendor.status).toBe(403);

    const adminCallingCustomer = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCallingCustomer.status).toBe(403);

    const adminCallingSuperAdmin = await request(app)
      .get('/api/v1/super-admin/admins')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCallingSuperAdmin.status).toBe(403);

    const vendorCallingAdmin = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${vendorToken}`);
    expect(vendorCallingAdmin.status).toBe(403);

    const vendorCallingCustomer = await request(app)
      .get('/api/v1/orders/my-orders')
      .set('Authorization', `Bearer ${vendorToken}`);
    expect(vendorCallingCustomer.status).toBe(403);

    const customerCallingAdmin = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerCallingAdmin.status).toBe(403);

    const customerCallingVendor = await request(app)
      .get('/api/v1/vendor/support/tickets')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerCallingVendor.status).toBe(403);

    // Mismatched X-Auth-Portal header rejected even on /auth/me
    const headerMismatch = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${vendorToken}`)
      .set('X-Auth-Portal', 'admin');
    expect(headerMismatch.status).toBe(403);

    // Verify JWT payloads include isolated sid and portal claims cleanly
    const decodedVendor = verifyAccessToken(vendorToken);
    const decodedRefresh = verifyRefreshToken(adminRes.body.data.refreshToken);
    expect(decodedVendor.portal).toBe('vendor');
    expect(decodedVendor.sid).toBeTruthy();
    expect(decodedRefresh.portal).toBe('admin');
    expect(decodedRefresh.jti).toBeTruthy();
  });

  it('allows logging out even after access token has expired and clears only target portal cookie', async () => {
    const vendorRes = await request(app).post('/api/v1/auth/login').send({
      email: 'vendor@shopsphere.test',
      password: 'StrongPass@123',
      portal: 'vendor',
    });
    const cookies = extractCookiesMap(vendorRes.headers['set-cookie']);
    const sid = verifyRefreshToken(cookies.ss_vendor_rt.value).sid;
    expect(sessionsById[sid]?.isRevoked).toBe(false);

    // Call logout WITHOUT valid Bearer accessToken (expired accessToken scenario)
    const logoutExpired = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', formatCookieHeader(cookies))
      .set('Authorization', 'Bearer expired.invalid.jwt')
      .set('X-Auth-Portal', 'vendor')
      .send({ portal: 'vendor' });

    expect(logoutExpired.status).toBe(200);
    expect(sessionsById[sid]?.isRevoked).toBe(true);
    expect(sessionsById[sid]?.revokedReason).toBe('logout');
    const cleared = extractCookiesMap(logoutExpired.headers['set-cookie']);
    expect(cleared.ss_vendor_rt?.value).toBe('');
  });

  it('applies Secure and SameSite=None cookie attributes cleanly in production cross-origin HTTPS requests and validates Customer-only logout isolation', async () => {
    const origNodeEnv = env.NODE_ENV;
    const origOrigins = [...env.ALLOWED_ORIGINS];
    env.NODE_ENV = 'production';
    env.ALLOWED_ORIGINS.push('https://shopsphere.vercel.app');
    try {
      const browserCookies = {};
      const adminRes = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', 'https://shopsphere.vercel.app')
        .set('Host', 'api.shopsphere.onrender.com')
        .set('X-Forwarded-Proto', 'https')
        .send({ email: 'admin@shopsphere.test', password: 'StrongPass@123', portal: 'admin' });
      const vendorRes = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', 'https://shopsphere.vercel.app')
        .set('Host', 'api.shopsphere.onrender.com')
        .set('X-Forwarded-Proto', 'https')
        .send({ email: 'vendor@shopsphere.test', password: 'StrongPass@123', portal: 'vendor' });
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', 'https://shopsphere.vercel.app')
        .set('Host', 'api.shopsphere.onrender.com')
        .set('X-Forwarded-Proto', 'https')
        .send({
          email: 'customer@shopsphere.test',
          password: 'StrongPass@123',
          portal: 'customer',
        });

      expect(loginRes.status).toBe(200);
      const rawCookie = String(loginRes.headers['set-cookie']?.[0] || '');
      expect(rawCookie).toContain('ss_customer_rt=');
      expect(rawCookie).toContain('HttpOnly');
      expect(rawCookie).toContain('Secure');
      expect(rawCookie).toContain('SameSite=None');

      Object.assign(
        browserCookies,
        extractCookiesMap(adminRes.headers['set-cookie']),
        extractCookiesMap(vendorRes.headers['set-cookie']),
        extractCookiesMap(loginRes.headers['set-cookie'])
      );

      // Logout ONLY Customer -> Admin and Vendor remain valid & refreshable
      const custLogout = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', formatCookieHeader(browserCookies))
        .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`)
        .send({ portal: 'customer' });
      expect(custLogout.status).toBe(200);
      browserCookies.ss_customer_rt = { value: '' };

      const [admCheck, vndCheck, custCheck] = await Promise.all([
        request(app)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${adminRes.body.data.accessToken}`),
        request(app)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${vendorRes.body.data.accessToken}`),
        request(app)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`),
      ]);
      expect(admCheck.status).toBe(200);
      expect(vndCheck.status).toBe(200);
      expect(custCheck.status).toBe(401);
    } finally {
      env.NODE_ENV = origNodeEnv;
      env.ALLOWED_ORIGINS = origOrigins;
    }
  });
});
