export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'EL BASHA GRILL — Cloud Ecosystem & Owner API',
    version: '1.0.0',
    description:
      'RESTful API v1 for Desktop POS Offline Sync, Central Cloud Operations, Printer Logs, and EL BASHA OWNER Android Application.',
  },
  servers: [{ url: '/api/v1', description: 'Primary Cloud API v1' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ BearerAuth: [] }],
  paths: {
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Login with username/password or PIN and receive JWT + Refresh Token',
        security: [],
        responses: { '200': { description: 'Authenticated' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token and issue new access token',
        security: [],
        responses: { '200': { description: 'Token refreshed' } },
      },
    },
    '/auth/logout': {
      post: { tags: ['Authentication'], summary: 'Revoke active session refresh token', responses: { '200': { description: 'Logged out' } } },
    },
    '/auth/me': {
      get: { tags: ['Authentication'], summary: 'Get authenticated user profile & permissions', responses: { '200': { description: 'User profile' } } },
    },
    '/owner/dashboard': {
      get: { tags: ['Owner App'], summary: 'Owner real-time dashboard KPIs, yesterday comparison, sync & POS connection status', responses: { '200': { description: 'Dashboard data' } } },
    },
    '/owner/sales': {
      get: { tags: ['Owner App'], summary: 'Detailed sales breakdown & accuracy disclosure', responses: { '200': { description: 'Sales breakdown' } } },
    },
    '/owner/reports/daily': {
      get: { tags: ['Owner Reports'], summary: 'Daily financial report (Gross, Discounts, Net, COGS, Expenses, Est. Profit)', responses: { '200': { description: 'Daily report' } } },
    },
    '/owner/reports/weekly': {
      get: { tags: ['Owner Reports'], summary: 'Weekly financial report', responses: { '200': { description: 'Weekly report' } } },
    },
    '/owner/reports/monthly': {
      get: { tags: ['Owner Reports'], summary: 'Monthly financial report', responses: { '200': { description: 'Monthly report' } } },
    },
    '/owner/orders': {
      get: { tags: ['Owner App'], summary: 'Paginated & filterable orders monitor with status and search', responses: { '200': { description: 'Orders list' } } },
    },
    '/owner/inventory': {
      get: { tags: ['Owner App'], summary: 'Ingredients, low/out-of-stock alerts, stock movements & purchases', responses: { '200': { description: 'Inventory overview' } } },
    },
    '/owner/employees': {
      get: { tags: ['Owner App'], summary: 'Employee sales leaderboard, order counts, and audit activity', responses: { '200': { description: 'Employees report' } } },
    },
    '/owner/expenses': {
      get: { tags: ['Owner App'], summary: 'Expenses log filtered by branch/date', responses: { '200': { description: 'Expenses list' } } },
    },
    '/owner/notifications': {
      get: { tags: ['Owner App'], summary: 'Real-time alerts (new order, low stock, POS offline, sync failures)', responses: { '200': { description: 'Notifications list' } } },
    },
    '/owner/devices': {
      get: { tags: ['Devices'], summary: 'List registered POS terminals and Android devices', responses: { '200': { description: 'Device list' } } },
    },
    '/owner/devices/register': {
      post: { tags: ['Devices'], summary: 'Register a Desktop POS or Android Owner device', responses: { '200': { description: 'Registered' } } },
    },
    '/owner/notifications/device-token': {
      post: { tags: ['Devices'], summary: 'Register Firebase Cloud Messaging (FCM) token for push notifications', responses: { '200': { description: 'Token saved' } } },
    },
    '/owner/devices/status': {
      get: { tags: ['Devices'], summary: 'Live connection & last sync timestamp of all POS terminals', responses: { '200': { description: 'Device statuses' } } },
    },
    '/products': {
      get: { tags: ['POS'], summary: 'Get active menu products', responses: { '200': { description: 'Products list' } } },
      post: { tags: ['POS'], summary: 'Create or update product', responses: { '201': { description: 'Created' } } },
    },
    '/categories': {
      get: { tags: ['POS'], summary: 'Get menu categories', responses: { '200': { description: 'Categories list' } } },
    },
    '/offers': {
      get: { tags: ['Offers'], summary: 'Get active/all restaurant offers ordered by sortOrder', responses: { '200': { description: 'Offers list' } } },
      post: { tags: ['Offers'], summary: 'Create or update an offer (Manager/Admin/Owner)', responses: { '201': { description: 'Saved' } } },
    },
    '/orders': {
      get: { tags: ['Orders'], summary: 'List orders with pagination and filtering', responses: { '200': { description: 'Orders' } } },
      post: { tags: ['Orders'], summary: 'Create order with Idempotency-Key & automatic recipe deduction', responses: { '201': { description: 'Created' } } },
    },
    '/orders/{id}': {
      get: { tags: ['Orders'], summary: 'Get full order details & status history', responses: { '200': { description: 'Order detail' } } },
    },
    '/orders/{id}/status': {
      patch: { tags: ['Orders'], summary: 'Transition order status', responses: { '200': { description: 'Updated' } } },
    },
    '/sync/push': {
      post: { tags: ['Synchronization'], summary: 'Push batch of offline outbox operations with idempotency deduplication', responses: { '200': { description: 'Batch processed' } } },
    },
    '/sync/pull': {
      get: { tags: ['Synchronization'], summary: 'Pull updated catalog, offers, users, and orders since timestamp', responses: { '200': { description: 'Snapshot delta' } } },
    },
    '/sync/status': {
      get: { tags: ['Synchronization'], summary: 'Get central sync logs and device sync health', responses: { '200': { description: 'Sync status' } } },
    },
    '/sync/acknowledge': {
      post: { tags: ['Synchronization'], summary: 'Explicitly acknowledge confirmed operation IDs', responses: { '200': { description: 'Acknowledged' } } },
    },
  },
};

export function renderSwaggerHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EL BASHA GRILL — API v1 Swagger Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #FFFFFF; color: #231610; font-family: system-ui, sans-serif; }
    .topbar { background: #8B1E1E !important; border-bottom: 2px solid #5E1111; }
    .swagger-ui .info .title { color: #8B1E1E; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: '/api/v1/openapi.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout'
      });
    };
  </script>
</body>
</html>`;
}
