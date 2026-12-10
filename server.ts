import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { posApiRouter } from './server/posApi';
import { thermalPrintRouter } from './server/thermalPrintRouter';
import { apiV1Router } from './server/v1/router';
import { realtimeHub } from './server/v1/realtime';

// Load environment variables if available
dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// CORS headers for Android Owner App & remote HTTPS clients
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,Idempotency-Key,X-Device-Id,X-Device-Token');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Mount Central Cloud Ecosystem API v1 (Auth, Owner App, Sync Engine, POS, Swagger Docs)
app.use('/api/v1', apiV1Router);

// Mount legacy POS Synchronization and Dual Thermal Printer ESC/POS APIs
app.use('/api/pos', posApiRouter);
app.use('/api/print', thermalPrintRouter);

// General health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'online',
    system: 'EL BASHA GRILL Cloud & POS Backend',
    apiV1: '/api/v1/docs',
    timestamp: new Date().toISOString(),
  });
});

async function startServer() {
  const server = http.createServer(app);
  realtimeHub.attach(server);

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    const hmrConfig = process.env.DISABLE_HMR === 'true' ? false : { server };
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrConfig,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[El Basha Server] Running on http://0.0.0.0:${PORT}`);
    console.log(`[API v1 + Swagger] http://0.0.0.0:${PORT}/api/v1/docs`);
    console.log(`[WebSocket Stream] ws://0.0.0.0:${PORT}/ws/v1/stream`);
  });
}

startServer();
