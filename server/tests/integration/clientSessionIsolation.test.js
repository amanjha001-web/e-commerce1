import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock browser globals BEFORE dynamically importing frontend modules
const createMemoryStorage = () => {
  const store = new Map();
  return {
    getItem: vi.fn((k) => (store.has(k) ? store.get(k) : null)),
    setItem: vi.fn((k, v) => {
      store.set(String(k), String(v));
    }),
    removeItem: vi.fn((k) => {
      store.delete(String(k));
    }),
    clear: vi.fn(() => {
      store.clear();
    }),
    key: vi.fn((i) => Array.from(store.keys())[i] ?? null),
    get length() {
      return store.size;
    },
    _dump: () => Object.fromEntries(store.entries()),
  };
};

describe('Frontend Multi-Role Session Isolation, Interceptors & Redux Tests', () => {
  let mockWindow;
  let mockLocalStorage;
  let mockSessionStorage;

  beforeEach(() => {
    vi.resetModules();
    mockLocalStorage = createMemoryStorage();
    mockSessionStorage = createMemoryStorage();

    mockWindow = {
      location: { pathname: '/', search: '' },
      localStorage: mockLocalStorage,
      sessionStorage: mockSessionStorage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    vi.stubGlobal('window', mockWindow);
    vi.stubGlobal('BroadcastChannel', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves portals accurately by API URL, headers, and current tab route without sharing localStorage tokens', async () => {
    const authSession = await import('../../../client/src/utils/authSession.js');

    // Legacy localStorage tokens are wiped cleanly
    mockLocalStorage.setItem('accessToken', 'legacy-token');
    mockLocalStorage.setItem('refreshToken', 'legacy-rt');
    mockLocalStorage.setItem('user', '{"role":"admin"}');
    authSession.clearLegacyGlobalAuthKeys();
    expect(mockLocalStorage.getItem('accessToken')).toBeNull();
    expect(mockLocalStorage.getItem('refreshToken')).toBeNull();
    expect(mockLocalStorage.getItem('user')).toBeNull();

    // API prefix matching
    expect(authSession.resolveRequestPortal('/admin/dashboard')).toBe('admin');
    expect(authSession.resolveRequestPortal('/super-admin/roles')).toBe('admin');
    expect(authSession.resolveRequestPortal('/vendor/orders')).toBe('vendor');
    expect(authSession.resolveRequestPortal('/vendors/dashboard/stats')).toBe('vendor');
    // Critical edge case: /vendor-requests belongs to Customer portal, NOT Vendor!
    expect(authSession.resolveRequestPortal('/vendor-requests')).toBe('customer');
    expect(authSession.resolveRequestPortal('/cart')).toBe('customer');
    expect(authSession.resolveRequestPortal('/orders/my-orders')).toBe('customer');

    // Shared routes adapt dynamically per tab URL
    mockWindow.location = { pathname: '/admin/orders', search: '' };
    expect(authSession.resolveRequestPortal('/notifications/unread-count')).toBe('admin');

    mockWindow.location = { pathname: '/vendor/support', search: '' };
    expect(authSession.resolveRequestPortal('/notifications/unread-count')).toBe('vendor');

    mockWindow.location = { pathname: '/products', search: '' };
    expect(authSession.resolveRequestPortal('/notifications/unread-count')).toBe('customer');

    // Explicit portal override takes precedence over URL
    expect(
      authSession.resolveRequestPortal('/auth/me', { _portal: 'admin' })
    ).toBe('admin');

    // Isolated sessionStorage per portal (no cross-overwrite, no refreshToken stored in storage)
    authSession.writePortalSession('admin', {
      accessToken: 'adm-tok',
      user: { _id: 'a1', role: 'admin', email: 'a@test.com' },
    });
    authSession.writePortalSession('vendor', {
      accessToken: 'vnd-tok',
      user: { _id: 'v1', role: 'vendor', email: 'v@test.com' },
    });
    authSession.writePortalSession('customer', {
      accessToken: 'cst-tok',
      user: { _id: 'c1', role: 'user', email: 'c@test.com' },
    });

    expect(authSession.readPortalSession('admin').accessToken).toBe('adm-tok');
    expect(authSession.readPortalSession('vendor').accessToken).toBe('vnd-tok');
    expect(authSession.readPortalSession('customer').accessToken).toBe('cst-tok');
    expect(mockLocalStorage.length).toBe(0);

    // Clearing Admin never touches Vendor or Customer
    authSession.clearPortalSession('admin');
    expect(authSession.readPortalSession('admin')).toBeNull();
    expect(authSession.readPortalSession('vendor').accessToken).toBe('vnd-tok');
    expect(authSession.readPortalSession('customer').accessToken).toBe('cst-tok');
  });

  it('coalesces concurrent 401 refreshes per portal (single-flight) and isolates refresh failures to only that portal', async () => {
    const axios = (await import('../../../client/node_modules/axios/index.js')).default;
    const apiModule = await import('../../../client/src/services/api.js');
    const api = apiModule.default;

    const clearedPortals = [];
    const refreshedPortals = [];
    apiModule.registerAuthSyncHandlers({
      onPortalCleared: ({ portal }) => clearedPortals.push(portal),
      onPortalRefreshed: (info) => refreshedPortals.push(info),
    });

    apiModule.setPortalAccessToken('admin', 'admin-valid-token', {
      _id: 'a1',
      role: 'admin',
    });
    apiModule.setPortalAccessToken('vendor', 'vendor-expired-token', {
      _id: 'v1',
      role: 'vendor',
    });
    apiModule.setPortalAccessToken('customer', 'customer-valid-token', {
      _id: 'c1',
      role: 'user',
    });

    let refreshVendorCount = 0;
    const axiosPostSpy = vi
      .spyOn(axios, 'post')
      .mockImplementation(async (url, body) => {
        if (String(url).includes('/auth/refresh-token') && body?.portal === 'vendor') {
          refreshVendorCount += 1;
          // Simulate slight async delay so concurrent 401 requests stack up cleanly
          await new Promise((r) => setTimeout(r, 15));
          return {
            data: {
              data: {
                accessToken: 'vendor-rotated-token',
                user: { _id: 'v1', role: 'vendor', email: 'v@test.com' },
              },
            },
          };
        }
        throw new Error('Unexpected refresh portal');
      });

    // Custom Axios adapter simulating expired token on first vendor attempt, success after refresh
    api.defaults.adapter = async (config) => {
      const authHeader = config.headers?.Authorization || config.headers?.authorization;
      if (config.url.startsWith('/vendor') && authHeader === 'Bearer vendor-expired-token') {
        const err = new Error('Expired access token');
        err.config = config;
        err.response = { status: 401, data: { message: 'Access token has expired' } };
        throw err;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { ok: true, usedAuth: authHeader, portal: config._portal },
      };
    };

    // Fire 3 concurrent Vendor requests with expired Vendor access token
    const [r1, r2, r3] = await Promise.all([
      api.get('/vendor/orders'),
      api.get('/vendor/products'),
      api.get('/vendors/dashboard'),
    ]);

    expect(refreshVendorCount).toBe(1); // Strictly single refresh request!
    expect(r1.data.usedAuth).toBe('Bearer vendor-rotated-token');
    expect(r2.data.usedAuth).toBe('Bearer vendor-rotated-token');
    expect(r3.data.usedAuth).toBe('Bearer vendor-rotated-token');
    expect(refreshedPortals).toHaveLength(1);
    expect(apiModule.getPortalAccessToken('admin')).toBe('admin-valid-token');
    expect(apiModule.getPortalAccessToken('customer')).toBe('customer-valid-token');

    // Now simulate Vendor refresh failure -> ONLY Vendor clears, Admin & Customer remain active!
    axiosPostSpy.mockRejectedValueOnce(
      Object.assign(new Error('Refresh reused'), { response: { status: 401 } })
    );
    api.defaults.adapter = async (config) => {
      const err = new Error('Unauthorized');
      err.config = config;
      err.response = { status: 401, data: { message: 'Expired' } };
      throw err;
    };

    await expect(api.get('/vendor/earnings')).rejects.toBeDefined();
    expect(clearedPortals).toEqual(['vendor']);
    expect(apiModule.getPortalAccessToken('vendor')).toBeNull();
    expect(apiModule.getPortalAccessToken('admin')).toBe('admin-valid-token');
    expect(apiModule.getPortalAccessToken('customer')).toBe('customer-valid-token');
  });

  it('maintains independent Redux portal states across logins, reloads, browser reopen restore, and single-portal logout', async () => {
    const storeModule = await import('../../../client/src/store/index.js');
    const store = storeModule.default;
    const authSlice = await import('../../../client/src/store/slices/authSlice.js');
    const authService = (await import('../../../client/src/services/auth.service.js')).default;
    const authSession = await import('../../../client/src/utils/authSession.js');
    const axios = (await import('../../../client/node_modules/axios/index.js')).default;

    vi.spyOn(authService, 'login').mockImplementation(async (creds, portal) => ({
      data: {
        user: {
          _id: `uid-${portal}`,
          email: creds.email,
          role: portal === 'admin' ? 'admin' : portal === 'vendor' ? 'vendor' : 'user',
        },
        accessToken: `tok-${portal}`,
        portal,
      },
    }));

    vi.spyOn(authService, 'logout').mockResolvedValue({ success: true });

    // 1. Login all 3 portals into the same Redux store cleanly
    await store.dispatch(
      authSlice.login({ email: 'a@test.com', password: 'pw', portal: 'admin' })
    );
    await store.dispatch(
      authSlice.login({ email: 'v@test.com', password: 'pw', portal: 'vendor' })
    );
    await store.dispatch(
      authSlice.login({ email: 'c@test.com', password: 'pw', portal: 'customer' })
    );

    let sessions = store.getState().auth.sessions;
    expect(sessions.admin.isAuthenticated).toBe(true);
    expect(sessions.admin.accessToken).toBe('tok-admin');
    expect(sessions.vendor.isAuthenticated).toBe(true);
    expect(sessions.vendor.accessToken).toBe('tok-vendor');
    expect(sessions.customer.isAuthenticated).toBe(true);
    expect(sessions.customer.accessToken).toBe('tok-customer');

    // 2. Logout Admin ONLY -> Vendor & Customer stay logged in!
    await store.dispatch(authSlice.logout('admin'));
    sessions = store.getState().auth.sessions;
    expect(sessions.admin.isAuthenticated).toBe(false);
    expect(sessions.admin.user).toBeNull();
    expect(sessions.vendor.isAuthenticated).toBe(true);
    expect(sessions.vendor.user.email).toBe('v@test.com');
    expect(sessions.customer.isAuthenticated).toBe(true);
    expect(sessions.customer.user.email).toBe('c@test.com');

    // 3. Simulate browser close & reopen: sessionStorage empty, restore Vendor cleanly via HttpOnly cookie endpoint
    mockSessionStorage.clear();
    store.dispatch(authSlice.clearPortalAuth('vendor'));
    expect(authSession.readPortalSession('vendor')).toBeNull();

    // Reset hydrated flag cleanly by dispatching restorePortalSession({ portal: 'vendor', force: true })
    vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        data: {
          accessToken: 'restored-vendor-tok',
          user: { _id: 'uid-vendor', email: 'v@test.com', role: 'vendor' },
        },
      },
    });

    await store.dispatch(
      authSlice.restorePortalSession({ portal: 'vendor', force: true })
    );
    sessions = store.getState().auth.sessions;
    expect(sessions.vendor.isAuthenticated).toBe(true);
    expect(sessions.vendor.accessToken).toBe('restored-vendor-tok');
    expect(authSession.readPortalSession('vendor')?.accessToken).toBe(
      'restored-vendor-tok'
    );
    expect(sessions.admin.isAuthenticated).toBe(false);
    expect(sessions.customer.isAuthenticated).toBe(true);
  });
});
