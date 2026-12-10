import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { centralDb } from './database';
import {
  AuthenticatedRequest,
  createRefreshToken,
  hashPassword,
  hashToken,
  rateLimit,
  requireAuth,
  requirePermission,
  requireRoles,
  ROLE_PERMISSIONS,
  signAccessToken,
  verifyPassword,
} from './security';
import { realtimeHub } from './realtime';
import { openApiSpec, renderSwaggerHtml } from './openapi';
import { CloudOrder, CloudSyncLog, CloudUser, SystemRole } from './types';

export const apiV1Router = Router();

apiV1Router.use(rateLimit(300, 60_000));

function ok(res: Response, data: any, meta?: any, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    ...(meta ? { meta } : {}),
    timestamp: new Date().toISOString(),
  });
}

function fail(res: Response, status: number, code: string, message: string, details?: any) {
  return res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
    timestamp: new Date().toISOString(),
  });
}

function sanitizeUser(u: CloudUser) {
  const { passwordHash: _p, pinHash: _pin, ...safe } = u;
  return safe;
}

function paginate<T>(items: T[], req: Request): { rows: T[]; meta: any } {
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
  const total = items.length;
  const start = (page - 1) * limit;
  const rows = items.slice(start, start + limit);
  return {
    rows,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

// ==========================================
// 0. Swagger / OpenAPI Docs & Health
// ==========================================
apiV1Router.get('/openapi.json', (_req, res) => res.json(openApiSpec));
apiV1Router.get('/docs', (_req, res) => res.type('html').send(renderSwaggerHtml()));
apiV1Router.get('/health', (_req, res) => {
  const state = centralDb.getState();
  return ok(res, {
    status: 'healthy',
    service: 'EL BASHA GRILL Cloud API v1',
    realtime: realtimeHub.getStats(),
    ordersCount: state.orders.length,
    devicesOnline: state.devices.filter((d) => d.status === 'online').length,
  });
});

// Server-Sent Events fallback stream
apiV1Router.get('/events', (req, res) => {
  realtimeHub.addSseClient(res);
  req.on('close', () => res.end());
});

// ==========================================
// 1. Authentication (JWT + Refresh Tokens)
// ==========================================
apiV1Router.post('/auth/login', (req, res) => {
  const { username, password, pin, deviceId, deviceName, deviceType } = req.body || {};
  const state = centralDb.getState();

  let user: CloudUser | undefined;
  if (username && password) {
    user = state.users.find(
      (u) =>
        u.active &&
        u.username.toLowerCase() === String(username).trim().toLowerCase() &&
        verifyPassword(String(password), u.passwordHash)
    );
  } else if (pin) {
    user = state.users.find((u) => u.active && verifyPassword(String(pin), u.pinHash));
  } else {
    return fail(res, 400, 'VALIDATION_ERROR', 'Provide username/password or pin');
  }

  if (!user) {
    return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid username, password, or PIN');
  }

  const { accessToken, expiresIn } = signAccessToken({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    branchId: user.branchId,
    permissions: user.permissions,
  });

  const refresh = createRefreshToken();
  const resolvedDeviceId = String(deviceId || `dev-${req.headers['user-agent']?.slice(0, 16) || 'web'}`);
  const now = new Date().toISOString();

  state.deviceSessions.unshift({
    id: `sess-${crypto.randomUUID()}`,
    userId: user.id,
    deviceId: resolvedDeviceId,
    refreshTokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
    revoked: false,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    createdAt: now,
  });
  if (state.deviceSessions.length > 500) state.deviceSessions.length = 500;

  // Upsert device status
  let dev = state.devices.find((d) => d.deviceId === resolvedDeviceId);
  if (!dev) {
    dev = {
      id: `devrec-${crypto.randomUUID()}`,
      deviceId: resolvedDeviceId,
      deviceName: deviceName || 'Terminal',
      deviceType: deviceType || 'desktop_pos',
      branchId: user.branchId,
      status: 'online',
      lastSeenAt: now,
      pendingOutboxCount: 0,
      createdAt: now,
    };
    state.devices.push(dev);
  } else {
    dev.status = 'online';
    dev.lastSeenAt = now;
  }

  centralDb.logAudit({
    userId: user.id,
    userName: user.name,
    role: user.role,
    action: 'تسجيل دخول API v1',
    category: 'auth',
    details: `Device: ${resolvedDeviceId}`,
    ipAddress: req.ip,
  });
  centralDb.persist();

  return ok(res, {
    accessToken,
    refreshToken: refresh.rawToken,
    tokenType: 'Bearer',
    expiresIn,
    user: sanitizeUser(user),
  });
});

apiV1Router.post('/auth/refresh', (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) {
    return fail(res, 400, 'VALIDATION_ERROR', 'refreshToken is required');
  }
  const state = centralDb.getState();
  const incomingHash = hashToken(String(refreshToken));
  const session = state.deviceSessions.find(
    (s) => s.refreshTokenHash === incomingHash && !s.revoked
  );
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    return fail(res, 401, 'INVALID_REFRESH_TOKEN', 'Refresh token invalid or expired');
  }

  const user = state.users.find((u) => u.id === session.userId && u.active);
  if (!user) {
    return fail(res, 401, 'USER_INACTIVE', 'User account is disabled');
  }

  // Rotate refresh token
  session.revoked = true;
  const nextRefresh = createRefreshToken();
  state.deviceSessions.unshift({
    id: `sess-${crypto.randomUUID()}`,
    userId: user.id,
    deviceId: session.deviceId,
    refreshTokenHash: nextRefresh.tokenHash,
    expiresAt: nextRefresh.expiresAt,
    revoked: false,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    createdAt: new Date().toISOString(),
  });

  const { accessToken, expiresIn } = signAccessToken({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    branchId: user.branchId,
    permissions: user.permissions,
  });
  centralDb.persist();

  return ok(res, {
    accessToken,
    refreshToken: nextRefresh.rawToken,
    tokenType: 'Bearer',
    expiresIn,
    user: sanitizeUser(user),
  });
});

apiV1Router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  const { refreshToken } = req.body || {};
  const state = centralDb.getState();
  if (refreshToken) {
    const incomingHash = hashToken(String(refreshToken));
    state.deviceSessions.forEach((s) => {
      if (s.refreshTokenHash === incomingHash) s.revoked = true;
    });
  } else if (req.auth?.sub) {
    state.deviceSessions.forEach((s) => {
      if (s.userId === req.auth!.sub) s.revoked = true;
    });
  }
  centralDb.persist();
  return ok(res, { loggedOut: true });
});

apiV1Router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = centralDb.getState();
  const user = state.users.find((u) => u.id === req.auth?.sub);
  if (!user) return fail(res, 404, 'NOT_FOUND', 'User not found');
  return ok(res, sanitizeUser(user));
});

// ==========================================
// 2. Owner Dashboard, Reports & Monitoring
// ==========================================
function getDayBounds(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).toISOString();
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString();
  return { start, end };
}

apiV1Router.get(
  '/owner/dashboard',
  requireAuth,
  requirePermission('owner:dashboard'),
  (req, res) => {
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const today = getDayBounds(0);
    const yesterday = getDayBounds(-1);

    const todayMetrics = centralDb.computeFinancialMetrics({
      startDate: today.start,
      endDate: today.end,
      branchId,
      periodLabel: 'Today',
    });
    const yesterdayMetrics = centralDb.computeFinancialMetrics({
      startDate: yesterday.start,
      endDate: yesterday.end,
      branchId,
      periodLabel: 'Yesterday',
    });

    const state = centralDb.getState();
    // Mark devices offline if lastSeenAt > 120s ago
    const nowMs = Date.now();
    state.devices.forEach((dev) => {
      const ageMs = nowMs - new Date(dev.lastSeenAt).getTime();
      dev.status = ageMs <= 120_000 ? 'online' : 'offline';
    });

    const posDevices = state.devices.filter((d) => d.deviceType === 'desktop_pos');
    const anyPosOnline = posDevices.some((d) => d.status === 'online');
    const latestSync = state.syncLogs[0]?.createdAt || null;

    // 7-day sales chart
    const salesChart = Array.from({ length: 7 }, (_, idx) => {
      const offset = idx - 6;
      const bounds = getDayBounds(offset);
      const m = centralDb.computeFinancialMetrics({
        startDate: bounds.start,
        endDate: bounds.end,
        branchId,
      });
      return {
        date: bounds.start.slice(0, 10),
        netSales: m.netSales,
        ordersCount: m.ordersCount,
        expensesTotal: m.expensesTotal,
      };
    });

    const yesterdayDeltaPercent =
      yesterdayMetrics.netSales > 0
        ? Math.round(((todayMetrics.netSales - yesterdayMetrics.netSales) / yesterdayMetrics.netSales) * 1000) / 10
        : todayMetrics.netSales > 0
        ? 100
        : 0;

    return ok(res, {
      today: todayMetrics,
      yesterday: yesterdayMetrics,
      yesterdayComparisonPercent: yesterdayDeltaPercent,
      salesChart,
      posConnection: {
        status: posDevices.length === 0 ? 'no_devices_registered' : anyPosOnline ? 'online' : 'offline',
        onlineDevicesCount: posDevices.filter((d) => d.status === 'online').length,
        totalPosDevices: posDevices.length,
        lastSuccessfulSyncAt: latestSync,
        offlineNotice:
          !anyPosOnline && posDevices.length > 0
            ? 'الكاشير غير متصل حالياً؛ أي طلبات جديدة محلية لن تظهر هنا حتى عودة الإنترنت وإتمام المزامنة.'
            : null,
      },
      unreadNotificationsCount: state.notifications.filter((n) => !n.read).length,
      lowStockAlertsCount: state.ingredients.filter((i) => i.currentStock <= i.minStock && i.status === 'active').length,
    });
  }
);

apiV1Router.get('/owner/sales', requireAuth, requirePermission('owner:reports'), (req, res) => {
  const startDate = req.query.startDate ? String(req.query.startDate) : getDayBounds(-30).start;
  const endDate = req.query.endDate ? String(req.query.endDate) : getDayBounds(0).end;
  const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
  const summary = centralDb.computeFinancialMetrics({ startDate, endDate, branchId, periodLabel: 'Sales Summary' });
  return ok(res, summary);
});

apiV1Router.get('/owner/reports/daily', requireAuth, requirePermission('owner:reports'), (req, res) => {
  const bounds = getDayBounds(0);
  const summary = centralDb.computeFinancialMetrics({
    startDate: bounds.start,
    endDate: bounds.end,
    branchId: req.query.branchId ? String(req.query.branchId) : undefined,
    periodLabel: 'تقرير اليوم',
  });
  return ok(res, summary);
});

apiV1Router.get('/owner/reports/weekly', requireAuth, requirePermission('owner:reports'), (req, res) => {
  const summary = centralDb.computeFinancialMetrics({
    startDate: getDayBounds(-6).start,
    endDate: getDayBounds(0).end,
    branchId: req.query.branchId ? String(req.query.branchId) : undefined,
    periodLabel: 'تقرير الأسبوع',
  });
  return ok(res, summary);
});

apiV1Router.get('/owner/reports/monthly', requireAuth, requirePermission('owner:reports'), (req, res) => {
  const summary = centralDb.computeFinancialMetrics({
    startDate: getDayBounds(-29).start,
    endDate: getDayBounds(0).end,
    branchId: req.query.branchId ? String(req.query.branchId) : undefined,
    periodLabel: 'تقرير الشهر',
  });
  return ok(res, summary);
});

apiV1Router.get('/owner/reports/custom', requireAuth, requirePermission('owner:reports'), (req, res) => {
  const startDate = req.query.startDate ? String(req.query.startDate) : getDayBounds(-7).start;
  const endDate = req.query.endDate ? String(req.query.endDate) : getDayBounds(0).end;
  const summary = centralDb.computeFinancialMetrics({
    startDate,
    endDate,
    branchId: req.query.branchId ? String(req.query.branchId) : undefined,
    periodLabel: 'تقرير مخصص',
  });
  return ok(res, summary);
});

apiV1Router.get('/owner/orders', requireAuth, requirePermission('owner:orders'), (req, res) => {
  const state = centralDb.getState();
  const status = req.query.status ? String(req.query.status) : undefined;
  const q = req.query.q ? String(req.query.q).trim().toLowerCase() : undefined;
  const branchId = req.query.branchId ? String(req.query.branchId) : undefined;

  let filtered = [...state.orders];
  if (branchId) filtered = filtered.filter((o) => o.branchId === branchId);
  if (status && status !== 'all') filtered = filtered.filter((o) => o.status === status);
  if (q) {
    filtered = filtered.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').includes(q) ||
        o.cashierName.toLowerCase().includes(q)
    );
  }
  const { rows, meta } = paginate(filtered, req);
  return ok(res, rows, meta);
});

apiV1Router.get('/owner/inventory', requireAuth, requirePermission('owner:inventory'), (_req, res) => {
  const state = centralDb.getState();
  const activeIngredients = state.ingredients.filter((i) => i.status !== 'archived');
  const lowStock = activeIngredients.filter((i) => i.currentStock > 0 && i.currentStock <= i.minStock);
  const outOfStock = activeIngredients.filter((i) => i.currentStock <= 0);

  return ok(res, {
    ingredients: activeIngredients,
    lowStockAlerts: lowStock,
    outOfStockAlerts: outOfStock,
    recentMovements: state.stockMovements.slice(0, 100),
    recentPurchases: state.purchases.slice(0, 50),
  });
});

apiV1Router.get('/owner/employees', requireAuth, requirePermission('owner:employees'), (_req, res) => {
  const state = centralDb.getState();
  const employeeStats = state.users.map((u) => {
    const userOrders = state.orders.filter(
      (o) => o.cashierId === u.id && o.status !== 'cancelled' && o.status !== 'refunded'
    );
    const totalSales = Math.round(userOrders.reduce((s, o) => s + o.total, 0) * 100) / 100;
    const recentLogs = state.auditLogs.filter((a) => a.userId === u.id).slice(0, 10);
    return {
      ...sanitizeUser(u),
      ordersCount: userOrders.length,
      totalSales,
      recentActivity: recentLogs,
    };
  });
  return ok(res, employeeStats);
});

apiV1Router.get('/owner/expenses', requireAuth, requirePermission('owner:expenses'), (req, res) => {
  const state = centralDb.getState();
  const { rows, meta } = paginate(state.expenses, req);
  return ok(res, rows, meta);
});

apiV1Router.get('/owner/notifications', requireAuth, requirePermission('owner:notifications'), (req, res) => {
  const state = centralDb.getState();
  const { rows, meta } = paginate(state.notifications, req);
  return ok(res, rows, meta);
});

apiV1Router.patch('/owner/notifications/:id/read', requireAuth, (req, res) => {
  const state = centralDb.getState();
  const notif = state.notifications.find((n) => n.id === req.params.id);
  if (!notif) return fail(res, 404, 'NOT_FOUND', 'Notification not found');
  notif.read = true;
  centralDb.persist();
  return ok(res, notif);
});

// ==========================================
// 3. Devices & Push Notification Tokens
// ==========================================
apiV1Router.get('/owner/devices', requireAuth, (_req, res) => {
  const state = centralDb.getState();
  const nowMs = Date.now();
  state.devices.forEach((d) => {
    d.status = nowMs - new Date(d.lastSeenAt).getTime() <= 120_000 ? 'online' : 'offline';
  });
  return ok(res, state.devices);
});

apiV1Router.get('/owner/devices/status', requireAuth, (_req, res) => {
  const state = centralDb.getState();
  const nowMs = Date.now();
  const summary = state.devices.map((d) => ({
    deviceId: d.deviceId,
    deviceName: d.deviceName,
    deviceType: d.deviceType,
    branchId: d.branchId,
    status: nowMs - new Date(d.lastSeenAt).getTime() <= 120_000 ? 'online' : 'offline',
    lastSeenAt: d.lastSeenAt,
    lastSyncAt: d.lastSyncAt,
    pendingOutboxCount: d.pendingOutboxCount,
  }));
  return ok(res, summary);
});

apiV1Router.post('/owner/devices/register', requireAuth, (req, res) => {
  const { deviceId, deviceName, deviceType, branchId, appVersion } = req.body || {};
  if (!deviceId || !deviceName) {
    return fail(res, 400, 'VALIDATION_ERROR', 'deviceId and deviceName are required');
  }
  const state = centralDb.getState();
  const now = new Date().toISOString();
  let dev = state.devices.find((d) => d.deviceId === deviceId);
  if (!dev) {
    dev = {
      id: `devrec-${crypto.randomUUID()}`,
      deviceId,
      deviceName,
      deviceType: deviceType || 'desktop_pos',
      branchId: branchId || 'branch-1',
      appVersion,
      status: 'online',
      lastSeenAt: now,
      pendingOutboxCount: 0,
      createdAt: now,
    };
    state.devices.push(dev);
  } else {
    dev.deviceName = deviceName;
    dev.deviceType = deviceType || dev.deviceType;
    dev.appVersion = appVersion || dev.appVersion;
    dev.status = 'online';
    dev.lastSeenAt = now;
  }
  centralDb.persist();
  realtimeHub.broadcast('device:status', dev);
  return ok(res, dev);
});

apiV1Router.post('/owner/devices/heartbeat', requireAuth, (req, res) => {
  const { deviceId, pendingOutboxCount } = req.body || {};
  if (!deviceId) return fail(res, 400, 'VALIDATION_ERROR', 'deviceId is required');
  const state = centralDb.getState();
  const now = new Date().toISOString();
  let dev = state.devices.find((d) => d.deviceId === deviceId);
  if (!dev) {
    dev = {
      id: `devrec-${crypto.randomUUID()}`,
      deviceId,
      deviceName: 'Desktop POS Terminal',
      deviceType: 'desktop_pos',
      branchId: 'branch-1',
      status: 'online',
      lastSeenAt: now,
      pendingOutboxCount: Number(pendingOutboxCount || 0),
      createdAt: now,
    };
    state.devices.push(dev);
  } else {
    const wasOffline = dev.status === 'offline';
    dev.status = 'online';
    dev.lastSeenAt = now;
    if (pendingOutboxCount !== undefined) dev.pendingOutboxCount = Number(pendingOutboxCount);
    if (wasOffline) {
      centralDb.createNotification({
        type: 'pos_online',
        severity: 'info',
        titleAr: `عودة اتصال الكاشير (${dev.deviceName})`,
        titleEn: `POS Online (${dev.deviceName})`,
        messageAr: 'عاد جهاز الكاشير للاتصال بالسيرفر المركزي',
        messageEn: 'POS terminal reconnected to central server',
        branchId: dev.branchId,
      });
    }
  }
  centralDb.persist();
  return ok(res, dev);
});

apiV1Router.post('/owner/notifications/device-token', requireAuth, (req, res) => {
  const { deviceId, fcmToken } = req.body || {};
  if (!deviceId || !fcmToken) {
    return fail(res, 400, 'VALIDATION_ERROR', 'deviceId and fcmToken are required');
  }
  const state = centralDb.getState();
  let dev = state.devices.find((d) => d.deviceId === deviceId);
  if (!dev) {
    dev = {
      id: `devrec-${crypto.randomUUID()}`,
      deviceId,
      deviceName: 'EL BASHA OWNER Android',
      deviceType: 'android_owner',
      branchId: 'branch-1',
      fcmToken,
      status: 'online',
      lastSeenAt: new Date().toISOString(),
      pendingOutboxCount: 0,
      createdAt: new Date().toISOString(),
    };
    state.devices.push(dev);
  } else {
    dev.fcmToken = fcmToken;
    dev.lastSeenAt = new Date().toISOString();
    dev.status = 'online';
  }
  centralDb.persist();
  return ok(res, { registered: true, deviceId });
});

// ==========================================
// 4. POS Catalog, Offers, Orders, Inventory & Printers
// ==========================================
apiV1Router.get('/categories', requireAuth, (_req, res) => {
  return ok(res, centralDb.getState().categories);
});

apiV1Router.post('/categories', requireAuth, requirePermission('catalog:write'), (req, res) => {
  const state = centralDb.getState();
  const payload = req.body;
  if (!payload?.nameAr) return fail(res, 400, 'VALIDATION_ERROR', 'nameAr is required');
  const id = payload.id || `cat-${crypto.randomUUID()}`;
  const idx = state.categories.findIndex((c) => c.id === id);
  const cat = {
    id,
    nameAr: payload.nameAr,
    nameEn: payload.nameEn || payload.nameAr,
    icon: payload.icon || 'flame',
    color: payload.color || '#8B1E1E',
    sortOrder: Number(payload.sortOrder ?? state.categories.length + 1),
    active: payload.active ?? true,
  };
  if (idx >= 0) state.categories[idx] = cat;
  else state.categories.push(cat);
  centralDb.persist();
  return ok(res, cat, undefined, 201);
});

apiV1Router.get('/products', requireAuth, (req, res) => {
  const state = centralDb.getState();
  let prods = state.products.filter((p) => p.isActive !== false);
  if (req.query.categoryId) {
    prods = prods.filter((p) => p.categoryId === String(req.query.categoryId));
  }
  return ok(res, prods);
});

apiV1Router.post('/products', requireAuth, requirePermission('catalog:write'), (req, res) => {
  const state = centralDb.getState();
  const p = req.body;
  if (!p?.nameAr || p.price === undefined) {
    return fail(res, 400, 'VALIDATION_ERROR', 'nameAr and price are required');
  }
  const id = p.id || `prod-${crypto.randomUUID()}`;
  const record = {
    id,
    nameAr: p.nameAr,
    nameEn: p.nameEn || p.nameAr,
    sku: p.sku || id,
    categoryId: p.categoryId || 'general',
    price: Number(p.price),
    costPrice: Number(p.costPrice || 0),
    image: p.image,
    description: p.description,
    available: p.available ?? true,
    prepTimeMinutes: Number(p.prepTimeMinutes || 15),
    kitchenStation: p.kitchenStation || 'GRILL_STATION',
    trackInventory: Boolean(p.trackInventory),
    isActive: p.isActive ?? true,
    variants: p.variants || [],
    updatedAt: new Date().toISOString(),
  };
  const idx = state.products.findIndex((x) => x.id === id);
  if (idx >= 0) state.products[idx] = record;
  else state.products.push(record);
  centralDb.persist();
  return ok(res, record, undefined, 201);
});

apiV1Router.get('/offers', requireAuth, (req, res) => {
  const state = centralDb.getState();
  const activeOnly = req.query.activeOnly === 'true';
  let offers = [...state.offers].sort((a, b) => a.sortOrder - b.sortOrder);
  if (activeOnly) {
    offers = offers.filter((o) => o.status === 'active');
  }
  return ok(res, offers);
});

apiV1Router.post('/offers', requireAuth, requirePermission('offers:write'), (req, res) => {
  const state = centralDb.getState();
  const o = req.body;
  if (!o?.nameAr || o.offerPrice === undefined) {
    return fail(res, 400, 'VALIDATION_ERROR', 'nameAr and offerPrice are required');
  }
  const now = new Date().toISOString();
  const id = o.id || `offer-${crypto.randomUUID()}`;
  const originalPrice = Number(o.originalPrice ?? o.offerPrice);
  const offerPrice = Number(o.offerPrice);
  const savingsAmount = Math.max(0, originalPrice - offerPrice);
  const savingsPercent = originalPrice > 0 ? Math.round((savingsAmount / originalPrice) * 100) : 0;

  const record = {
    id,
    nameAr: o.nameAr,
    nameEn: o.nameEn || o.nameAr,
    description: o.description,
    imageUrl: o.imageUrl,
    components: o.components || [],
    originalPrice,
    offerPrice,
    savingsAmount,
    savingsPercent,
    status: o.status || 'active',
    sortOrder: Number(o.sortOrder ?? state.offers.length + 1),
    startDate: o.startDate,
    endDate: o.endDate,
    maxTotalRedemptions: o.maxTotalRedemptions,
    currentRedemptions: Number(o.currentRedemptions || 0),
    createdAt: o.createdAt || now,
    updatedAt: now,
  };
  const idx = state.offers.findIndex((x) => x.id === id);
  if (idx >= 0) state.offers[idx] = record;
  else state.offers.push(record);
  centralDb.persist();
  return ok(res, record, undefined, 201);
});

apiV1Router.get('/orders', requireAuth, requirePermission('orders:read'), (req, res) => {
  const state = centralDb.getState();
  let orders = [...state.orders];
  if (req.query.status) orders = orders.filter((o) => o.status === String(req.query.status));
  if (req.query.branchId) orders = orders.filter((o) => o.branchId === String(req.query.branchId));
  const { rows, meta } = paginate(orders, req);
  return ok(res, rows, meta);
});

apiV1Router.get('/orders/:id', requireAuth, requirePermission('orders:read'), (req, res) => {
  const state = centralDb.getState();
  const order = state.orders.find((o) => o.id === req.params.id);
  if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found');
  const history = state.orderStatusHistory.filter((h) => h.orderId === order.id);
  return ok(res, { ...order, statusHistory: history });
});

apiV1Router.post('/orders', requireAuth, requirePermission('orders:create'), (req: AuthenticatedRequest, res) => {
  const idempotencyKey =
    (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey;
  const result = centralDb.createOrSyncOrder(
    { ...req.body, idempotencyKey },
    {
      userId: req.auth!.sub,
      userName: req.auth!.name,
      role: req.auth!.role,
      deviceId: req.headers['x-device-id'] as string,
    }
  );
  return ok(
    res,
    { order: result.order, duplicate: result.duplicate, stockMovements: result.stockMovements },
    undefined,
    result.duplicate ? 200 : 201
  );
});

apiV1Router.patch('/orders/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const { status, reason } = req.body || {};
  if (!status) return fail(res, 400, 'VALIDATION_ERROR', 'status is required');
  if (status === 'cancelled' && !['super_admin', 'owner', 'admin', 'manager'].includes(req.auth!.role)) {
    return fail(res, 403, 'FORBIDDEN', 'Only Manager/Admin/Owner can cancel orders');
  }
  const updated = centralDb.updateOrderStatus(
    req.params.id,
    status,
    { userId: req.auth!.sub, userName: req.auth!.name, role: req.auth!.role },
    reason
  );
  if (!updated) return fail(res, 404, 'NOT_FOUND', 'Order not found');
  return ok(res, updated);
});

apiV1Router.post('/inventory/adjust', requireAuth, requirePermission('inventory:adjust'), (req: AuthenticatedRequest, res) => {
  const { ingredientId, quantityDelta, movementType, notes } = req.body || {};
  if (!ingredientId || quantityDelta === undefined) {
    return fail(res, 400, 'VALIDATION_ERROR', 'ingredientId and quantityDelta are required');
  }
  const resAdj = centralDb.adjustInventory({
    ingredientId,
    quantityDelta: Number(quantityDelta),
    movementType: movementType === 'wastage' ? 'wastage' : 'adjustment',
    actorName: req.auth!.name,
    notes,
  });
  if (!resAdj) return fail(res, 404, 'NOT_FOUND', 'Ingredient not found');
  return ok(res, resAdj);
});

apiV1Router.get('/printers/logs', requireAuth, (req, res) => {
  const state = centralDb.getState();
  return ok(res, {
    jobs: state.printerJobs.slice(0, 100),
    logs: state.printerLogs.slice(0, 150),
  });
});

apiV1Router.post('/printers/logs', requireAuth, (req: AuthenticatedRequest, res) => {
  const { job, log } = req.body || {};
  const state = centralDb.getState();
  const now = new Date().toISOString();
  if (job) {
    const idx = state.printerJobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) state.printerJobs[idx] = job;
    else state.printerJobs.unshift({ ...job, createdAt: job.createdAt || now });
    if (state.printerJobs.length > 500) state.printerJobs.length = 500;
  }
  if (log) {
    const entry = {
      id: log.id || `plog-${crypto.randomUUID()}`,
      jobId: log.jobId || job?.id || 'manual',
      orderId: log.orderId || '',
      orderNumber: log.orderNumber || '',
      event: log.event || 'printed',
      details: log.details || '',
      actorName: req.auth!.name,
      createdAt: log.createdAt || now,
    };
    state.printerLogs.unshift(entry);
    if (state.printerLogs.length > 1000) state.printerLogs.length = 1000;
    realtimeHub.broadcast('printer:log', entry);
  }
  centralDb.persist();
  return ok(res, { recorded: true }, undefined, 201);
});

// ==========================================
// 5. Users & RBAC Management (Owner/Admin/SuperAdmin)
// ==========================================
apiV1Router.get('/users', requireAuth, requirePermission('users:manage'), (_req, res) => {
  return ok(res, centralDb.getState().users.map(sanitizeUser));
});

apiV1Router.post('/users', requireAuth, requireRoles('super_admin', 'owner', 'admin'), (req: AuthenticatedRequest, res) => {
  const { id, name, username, email, phone, role, branchId, password, pin, permissions, active } = req.body || {};
  if (!name || !username || !role) {
    return fail(res, 400, 'VALIDATION_ERROR', 'name, username, and role are required');
  }
  const state = centralDb.getState();
  const now = new Date().toISOString();
  const validRole = (role as SystemRole) in ROLE_PERMISSIONS ? (role as SystemRole) : 'cashier';

  const existing = id
    ? state.users.find((u) => u.id === id)
    : state.users.find((u) => u.username.toLowerCase() === String(username).trim().toLowerCase());

  if (existing) {
    existing.name = name;
    existing.email = email;
    existing.phone = phone;
    existing.role = validRole;
    existing.branchId = branchId || existing.branchId;
    existing.permissions = Array.isArray(permissions) ? permissions : ROLE_PERMISSIONS[validRole];
    existing.active = active ?? existing.active;
    if (password) existing.passwordHash = hashPassword(String(password));
    if (pin) existing.pinHash = hashPassword(String(pin));
    existing.updatedAt = now;
    centralDb.logAudit({
      userId: req.auth!.sub,
      userName: req.auth!.name,
      role: req.auth!.role,
      action: `تحديث حساب موظف (${existing.username})`,
      category: 'auth',
      details: `Role: ${validRole}, Active: ${existing.active}`,
    });
    centralDb.persist();
    return ok(res, sanitizeUser(existing));
  }

  const created: CloudUser = {
    id: id || `usr-${crypto.randomUUID()}`,
    name,
    username: String(username).trim(),
    email,
    phone,
    role: validRole,
    branchId: branchId || 'branch-1',
    passwordHash: hashPassword(String(password || '123456')),
    pinHash: pin ? hashPassword(String(pin)) : undefined,
    permissions: Array.isArray(permissions) ? permissions : ROLE_PERMISSIONS[validRole],
    active: active ?? true,
    createdAt: now,
    updatedAt: now,
  };
  state.users.push(created);
  centralDb.logAudit({
    userId: req.auth!.sub,
    userName: req.auth!.name,
    role: req.auth!.role,
    action: `إنشاء حساب موظف جديد (${created.username})`,
    category: 'auth',
    details: `Role: ${validRole}`,
  });
  centralDb.persist();
  return ok(res, sanitizeUser(created), undefined, 201);
});

apiV1Router.get('/audit-logs', requireAuth, requirePermission('audit:read'), (req, res) => {
  const { rows, meta } = paginate(centralDb.getState().auditLogs, req);
  return ok(res, rows, meta);
});

// ==========================================
// 6. Offline-First Synchronization Engine
// ==========================================
apiV1Router.post('/sync/push', requireAuth, requirePermission('sync:push'), (req: AuthenticatedRequest, res) => {
  const { deviceId = 'desktop-pos-main', operations = [] } = req.body || {};
  if (!Array.isArray(operations)) {
    return fail(res, 400, 'VALIDATION_ERROR', 'operations array is required');
  }

  const state = centralDb.getState();
  const now = new Date().toISOString();
  const results: Array<{
    operationId: string;
    idempotencyKey: string;
    entity: string;
    entityId: string;
    status: 'synced' | 'duplicate_ignored' | 'conflict_resolved' | 'failed';
    message: string;
  }> = [];

  for (const op of operations) {
    const operationId = String(op.operationId || op.id || crypto.randomUUID());
    const idempotencyKey = String(op.idempotencyKey || `${op.entity}:${op.entityId}:${op.action}`);
    const entity = String(op.entity || '');
    const entityId = String(op.entityId || '');
    const action = op.action || 'create';

    try {
      // Global idempotency guard
      if (state.processedIdempotencyKeys[idempotencyKey] && entity !== 'orders' && action === 'create') {
        const logEntry: CloudSyncLog = {
          id: `slog-${crypto.randomUUID()}`,
          operationId,
          idempotencyKey,
          deviceId,
          entity,
          entityId,
          action,
          status: 'duplicate_ignored',
          message: 'Operation already applied earlier (idempotent skip)',
          createdAt: now,
        };
        state.syncLogs.unshift(logEntry);
        results.push({
          operationId,
          idempotencyKey,
          entity,
          entityId,
          status: 'duplicate_ignored',
          message: logEntry.message,
        });
        continue;
      }

      if (entity === 'orders') {
        if (action === 'create') {
          const out = centralDb.createOrSyncOrder(
            { ...(op.payload || {}), id: entityId, idempotencyKey, operationId },
            {
              userId: req.auth!.sub,
              userName: req.auth!.name,
              role: req.auth!.role,
              deviceId,
            }
          );
          const status = out.duplicate ? 'duplicate_ignored' : 'synced';
          results.push({
            operationId,
            idempotencyKey,
            entity,
            entityId: out.order.id,
            status,
            message: out.duplicate
              ? 'Order already synced earlier (no duplicate order or double inventory deduction)'
              : 'Order persisted and inventory deducted once',
          });
        } else if (action === 'update') {
          const existing = state.orders.find((o) => o.id === entityId);
          if (existing) {
            // Conflict rule: never delete paid orders; update status/print metadata safely
            const nextStatus = op.payload?.status as CloudOrder['status'] | undefined;
            if (nextStatus && nextStatus !== existing.status) {
              centralDb.updateOrderStatus(
                existing.id,
                nextStatus,
                { userId: req.auth!.sub, userName: req.auth!.name, role: req.auth!.role },
                'Synced offline status update'
              );
            }
            if (op.payload?.printStatus) existing.printStatus = op.payload.printStatus;
            if (op.payload?.kitchenPrintStatus) existing.kitchenPrintStatus = op.payload.kitchenPrintStatus;
            existing.updatedAt = now;
          }
          results.push({
            operationId,
            idempotencyKey,
            entity,
            entityId,
            status: 'synced',
            message: 'Order update reconciled',
          });
        }
      } else if (entity === 'products' && op.payload) {
        const idx = state.products.findIndex((p) => p.id === entityId);
        if (action === 'delete' && idx >= 0) {
          state.products[idx].isActive = false;
        } else {
          const record = { ...op.payload, id: entityId, updatedAt: now };
          if (idx >= 0) state.products[idx] = record;
          else state.products.push(record);
        }
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Product synced' });
      } else if (entity === 'categories' && op.payload) {
        const idx = state.categories.findIndex((c) => c.id === entityId);
        if (idx >= 0) state.categories[idx] = op.payload;
        else state.categories.push(op.payload);
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Category synced' });
      } else if (entity === 'offers' && op.payload) {
        const idx = state.offers.findIndex((o) => o.id === entityId);
        if (idx >= 0) state.offers[idx] = { ...op.payload, updatedAt: now };
        else state.offers.push({ ...op.payload, updatedAt: now });
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Offer synced' });
      } else if (entity === 'ingredients' && op.payload) {
        const idx = state.ingredients.findIndex((i) => i.id === entityId);
        if (idx >= 0) state.ingredients[idx] = { ...op.payload, updatedAt: now };
        else state.ingredients.push({ ...op.payload, updatedAt: now });
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Ingredient synced' });
      } else if (entity === 'recipes' && op.payload) {
        const idx = state.recipes.findIndex((r) => r.productId === op.payload.productId || r.id === entityId);
        if (idx >= 0) state.recipes[idx] = { ...op.payload, id: entityId, updatedAt: now };
        else state.recipes.push({ ...op.payload, id: entityId, updatedAt: now });
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Recipe synced' });
      } else if (entity === 'expenses' && op.payload) {
        const exists = state.expenses.some((e) => e.id === entityId);
        if (!exists) {
          state.expenses.unshift({
            ...op.payload,
            id: entityId,
            idempotencyKey,
            userId: op.payload.userId || req.auth!.sub,
            userName: op.payload.userName || req.auth!.name,
            createdAt: op.payload.createdAt || now,
          });
        }
        results.push({
          operationId,
          idempotencyKey,
          entity,
          entityId,
          status: exists ? 'duplicate_ignored' : 'synced',
          message: exists ? 'Expense already synced' : 'Expense synced',
        });
      } else if (entity === 'shifts' && op.payload) {
        const idx = state.cashSessions.findIndex((s) => s.id === entityId);
        if (idx >= 0) state.cashSessions[idx] = op.payload;
        else state.cashSessions.unshift(op.payload);
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Shift synced' });
      } else if (entity === 'customers' && op.payload) {
        const idx = state.customers.findIndex((c) => c.id === entityId);
        if (idx >= 0) state.customers[idx] = op.payload;
        else state.customers.push(op.payload);
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Customer synced' });
      } else if (entity === 'tables' && op.payload) {
        const idx = state.tables.findIndex((t) => t.id === entityId);
        if (idx >= 0) state.tables[idx] = op.payload;
        else state.tables.push(op.payload);
        results.push({ operationId, idempotencyKey, entity, entityId, status: 'synced', message: 'Table synced' });
      } else {
        results.push({
          operationId,
          idempotencyKey,
          entity,
          entityId,
          status: 'synced',
          message: `Entity '${entity}' acknowledged`,
        });
      }

      state.processedIdempotencyKeys[idempotencyKey] = {
        entityId,
        processedAt: now,
      };
      state.syncLogs.unshift({
        id: `slog-${crypto.randomUUID()}`,
        operationId,
        idempotencyKey,
        deviceId,
        entity,
        entityId,
        action,
        status: results[results.length - 1].status,
        message: results[results.length - 1].message,
        createdAt: now,
      });
    } catch (err: any) {
      results.push({
        operationId,
        idempotencyKey,
        entity,
        entityId,
        status: 'failed',
        message: err?.message || 'Sync error',
      });
    }
  }

  if (state.syncLogs.length > 1000) state.syncLogs.length = 1000;

  // Update device heartbeat & lastSyncAt
  let dev = state.devices.find((d) => d.deviceId === deviceId);
  if (!dev) {
    dev = {
      id: `devrec-${crypto.randomUUID()}`,
      deviceId,
      deviceName: 'Desktop POS Terminal',
      deviceType: 'desktop_pos',
      branchId: 'branch-1',
      status: 'online',
      lastSeenAt: now,
      lastSyncAt: now,
      pendingOutboxCount: 0,
      createdAt: now,
    };
    state.devices.push(dev);
  } else {
    dev.status = 'online';
    dev.lastSeenAt = now;
    dev.lastSyncAt = now;
  }

  centralDb.persist();
  realtimeHub.broadcast('sync:pushed', { deviceId, count: results.length });

  return ok(res, {
    deviceId,
    processedCount: results.length,
    syncedCount: results.filter((r) => r.status === 'synced' || r.status === 'duplicate_ignored').length,
    failedCount: results.filter((r) => r.status === 'failed').length,
    results,
    syncedAt: now,
  });
});

apiV1Router.get('/sync/pull', requireAuth, requirePermission('sync:pull'), (req, res) => {
  const since = req.query.since ? new Date(String(req.query.since)).getTime() : 0;
  const state = centralDb.getState();

  return ok(res, {
    serverTime: new Date().toISOString(),
    settings: state.settings,
    branches: state.branches,
    categories: state.categories,
    products: state.products,
    offers: state.offers,
    ingredients: state.ingredients,
    recipes: state.recipes,
    tables: state.tables,
    orders: since > 0 ? state.orders.filter((o) => new Date(o.updatedAt).getTime() >= since) : state.orders.slice(0, 200),
  });
});

apiV1Router.get('/sync/status', requireAuth, (_req, res) => {
  const state = centralDb.getState();
  return ok(res, {
    devices: state.devices,
    recentLogs: state.syncLogs.slice(0, 100),
    totalProcessedKeys: Object.keys(state.processedIdempotencyKeys).length,
  });
});

apiV1Router.post('/sync/acknowledge', requireAuth, (req, res) => {
  const { deviceId, operationIds = [] } = req.body || {};
  const state = centralDb.getState();
  const dev = state.devices.find((d) => d.deviceId === deviceId);
  if (dev) {
    dev.pendingOutboxCount = 0;
    dev.lastSyncAt = new Date().toISOString();
    centralDb.persist();
  }
  return ok(res, { acknowledged: Array.isArray(operationIds) ? operationIds.length : 0 });
});
