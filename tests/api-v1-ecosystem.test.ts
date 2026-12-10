import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { apiV1Router } from '../server/v1/router';
import { centralDb } from '../server/v1/database';

function requestJson(
  port: number,
  method: string,
  path: string,
  body?: any,
  token?: string
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: `/api/v1${path}`,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode || 0, json: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode || 0, json: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', apiV1Router);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const port = address.port;

  try {
    console.log('1. Testing /api/v1/health & /api/v1/openapi.json...');
    const health = await requestJson(port, 'GET', '/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.success, true);

    const spec = await requestJson(port, 'GET', '/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.json.openapi, '3.0.3');

    console.log('2. Testing JWT Login, Refresh Rotation & RBAC Enforcement...');
    const ownerLogin = await requestJson(port, 'POST', '/auth/login', {
      username: 'owner',
      password: 'owner123',
      deviceId: 'test-owner-android',
      deviceType: 'android_owner',
    });
    assert.equal(ownerLogin.status, 200);
    assert.ok(ownerLogin.json.data.accessToken);
    assert.ok(ownerLogin.json.data.refreshToken);
    const ownerToken = ownerLogin.json.data.accessToken;

    const refreshRes = await requestJson(port, 'POST', '/auth/refresh', {
      refreshToken: ownerLogin.json.data.refreshToken,
    });
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.json.data.accessToken);

    // Reusing rotated refresh token must fail 401
    const replayRefresh = await requestJson(port, 'POST', '/auth/refresh', {
      refreshToken: ownerLogin.json.data.refreshToken,
    });
    assert.equal(replayRefresh.status, 401);

    const cashierLogin = await requestJson(port, 'POST', '/auth/login', {
      username: 'cashier',
      password: 'cashier123',
      deviceId: 'test-cashier-pos',
      deviceType: 'desktop_pos',
    });
    assert.equal(cashierLogin.status, 200);
    const cashierToken = cashierLogin.json.data.accessToken;

    // RBAC: Cashier forbidden from Owner Dashboard & User Management
    const forbiddenDash = await requestJson(port, 'GET', '/owner/dashboard', undefined, cashierToken);
    assert.equal(forbiddenDash.status, 403);

    const forbiddenUsers = await requestJson(port, 'GET', '/users', undefined, cashierToken);
    assert.equal(forbiddenUsers.status, 403);

    // Owner allowed on Owner Dashboard
    const allowedDash = await requestJson(port, 'GET', '/owner/dashboard', undefined, ownerToken);
    assert.equal(allowedDash.status, 200);
    assert.equal(allowedDash.json.success, true);

    console.log('3. Testing Offline Sync Idempotency & Recipe Inventory Deduction...');
    const ingId = `ing-test-${Date.now()}`;
    const prodId = `prod-test-${Date.now()}`;
    const orderId = `ord-test-${Date.now()}`;
    const idempotencyKey = `orders:${orderId}:create:initial`;

    const state = centralDb.getState();
    state.ingredients.push({
      id: ingId,
      name: 'لحم اختبار تكاملي',
      unit: 'كجم',
      currentStock: 10,
      minStock: 2,
      costPerUnit: 300,
      status: 'active',
      updatedAt: new Date().toISOString(),
    });
    state.recipes.push({
      id: `rec-test-${Date.now()}`,
      productId: prodId,
      productName: 'كباب اختبار',
      items: [{ ingredientId: ingId, ingredientName: 'لحم اختبار تكاملي', quantity: 0.5, unit: 'كجم' }],
      totalCost: 150,
      updatedAt: new Date().toISOString(),
    });

    const syncBatch = {
      deviceId: 'test-cashier-pos',
      operations: [
        {
          operationId: `op-1-${Date.now()}`,
          idempotencyKey,
          entity: 'orders',
          entityId: orderId,
          action: 'create',
          payload: {
            id: orderId,
            orderNumber: `ORD-TEST-${Date.now()}`,
            type: 'dine_in',
            subtotal: 550,
            discountAmount: 50,
            total: 500,
            paidAmount: 500,
            status: 'confirmed',
            paymentStatus: 'paid',
            payments: [{ id: 'pay-1', orderId, method: 'cash', amount: 500, createdAt: new Date().toISOString() }],
            items: [
              {
                id: 'item-1',
                productId: prodId,
                productNameAr: 'كباب اختبار بوصفة',
                unitPrice: 250,
                costPrice: 0,
                quantity: 2,
                itemTotal: 500,
                kitchenStation: 'GRILL_STATION',
              },
              {
                id: 'item-2',
                productId: `prod-nocost-${Date.now()}`,
                productNameAr: 'صنف بدون تكلفة أو وصفة',
                unitPrice: 50,
                costPrice: 0,
                quantity: 1,
                itemTotal: 50,
                kitchenStation: 'GRILL_STATION',
              },
            ],
            createdAt: new Date().toISOString(),
          },
        },
      ],
    };

    const push1 = await requestJson(port, 'POST', '/sync/push', syncBatch, cashierToken);
    assert.equal(push1.status, 200);
    assert.equal(push1.json.data.results[0].status, 'synced');

    // Inventory deducted once: 10 - (0.5 * 2) = 9.0
    const afterFirstPushStock = centralDb.getState().ingredients.find((i) => i.id === ingId)!.currentStock;
    assert.equal(afterFirstPushStock, 9);

    // Push identical idempotencyKey again -> duplicate_ignored & NO double deduction
    const push2 = await requestJson(port, 'POST', '/sync/push', syncBatch, cashierToken);
    assert.equal(push2.status, 200);
    assert.equal(push2.json.data.results[0].status, 'duplicate_ignored');

    const afterSecondPushStock = centralDb.getState().ingredients.find((i) => i.id === ingId)!.currentStock;
    assert.equal(afterSecondPushStock, 9);

    const matchingOrders = centralDb.getState().orders.filter((o) => o.id === orderId);
    assert.equal(matchingOrders.length, 1);
    assert.equal(matchingOrders[0].syncStatus, 'cloud_confirmed');

    console.log('4. Testing Financial Accuracy & Incomplete Cost Warning...');
    const dailyReport = await requestJson(port, 'GET', '/owner/reports/daily', undefined, ownerToken);
    assert.equal(dailyReport.status, 200);
    const fin = dailyReport.json.data;
    assert.ok(fin.grossSales >= 550);
    assert.ok(fin.discountsTotal >= 50);
    assert.ok(fin.netSales >= 500);
    assert.ok(fin.cashCollected >= 500);
    assert.ok(fin.cogsTotal >= 300);
    assert.equal(fin.hasIncompleteCostData, true);
    assert.ok(fin.missingCostItemsCount >= 1);

    console.log('5. Testing Printer Job & Log Persistence...');
    const printerRes = await requestJson(
      port,
      'POST',
      '/printers/logs',
      {
        job: {
          id: `pjob-test-${Date.now()}`,
          orderId,
          orderNumber: matchingOrders[0].orderNumber,
          target: 'kitchen_80mm',
          printerName: 'Rongta RP350',
          status: 'printed',
          copies: 1,
          isReprint: false,
        },
        log: {
          orderId,
          orderNumber: matchingOrders[0].orderNumber,
          event: 'printed',
          details: 'Integration test kitchen print ticket OK',
        },
      },
      cashierToken
    );
    assert.equal(printerRes.status, 201);
    assert.equal(printerRes.json.data.recorded, true);

    console.log('✅ All API v1 Ecosystem Integration Tests PASSED!');
  } finally {
    // Cleanup temporary test records from in-memory/persisted test data
    const st = centralDb.getState();
    st.orders = st.orders.filter((o) => !o.id.startsWith('ord-test-'));
    st.ingredients = st.ingredients.filter((i) => !i.id.startsWith('ing-test-'));
    st.recipes = st.recipes.filter((r) => !r.id.startsWith('rec-test-'));
    st.stockMovements = st.stockMovements.filter((m) => !m.referenceId.startsWith('ord-test-'));
    st.printerJobs = st.printerJobs.filter((p) => !p.id.startsWith('pjob-test-'));
    st.printerLogs = st.printerLogs.filter((p) => !p.orderId.startsWith('ord-test-'));
    centralDb.persist();
    server.close();
  }
}

runTests().catch((err) => {
  console.error('❌ API v1 Ecosystem Integration Test Failed:', err);
  process.exit(1);
});
