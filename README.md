# EL BASHA GRILL — Complete Restaurant Ecosystem (`مشويات الباشا ... انت الباشا`)

Production-ready, interconnected restaurant ecosystem unifying:
1. **Desktop POS & Admin Web App** (`/src`, Electron-ready, Offline-First Outbox Queue + Local Persistence).
2. **Live Central Cloud Server (`/api/v1/*`)** (`/server.ts` + `/server/v1/*`, JWT + Refresh Tokens, 6-Role RBAC, WebSockets `/ws/v1/stream`, SSE `/api/v1/events`, OpenAPI/Swagger `/api/v1/docs`).
3. **Standalone Python FastAPI + PostgreSQL + Alembic Backend** (`/backend-fastapi`, 32 normalized tables with UUIDs, FKs, indexes, Docker Compose, and `alembic` migrations).
4. **Native Android Owner App (`EL BASHA OWNER`)** (`/android-owner-app`, Kotlin + Jetpack Compose Material 3 Dark Emerald, Retrofit/OkHttp JWT Authenticator, EncryptedSharedPreferences, WebSocket live updates, FCM push alerts, AR/EN RTL+LTR).

---

## System Architecture

```text
+---------------------------+        HTTPS /api/v1/* + WSS        +------------------------------+
|  Desktop POS Terminal     | <=================================> |   Central Cloud Backend      |
|  (React + Electron +      |   Offline Outbox + Idempotency Key  |   /api/v1/* + /ws/v1/stream  |
|   Local Outbox Engine)    |                                     +------------------------------+
+---------------------------+                                                    ^
        |                                                                        | HTTPS /api/v1/*
        v (80mm ESC/POS / LAN / USB)                                             v (JWT + Refresh + FCM)
+---------------------------+                                     +------------------------------+
| Shared Kitchen Printer    |                                     |  Android Owner App           |
| Non-blocking + Print Logs |                                     |  (Kotlin + Jetpack Compose)  |
+---------------------------+                                     +------------------------------+
```

---

## Default Accounts & Credentials

| Role | Username | Password | Quick PIN | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Owner (`owner`)** | `owner` | `owner123` | `9999` | Live Owner Command Center, Financial Reports, Inventory, Orders, Staff, Devices |
| **Admin (`admin`)** | `admin` | `admin` | `1234` | Full System Control, POS, Printer Diagnostics, Users, Branches, Settings |
| **Cashier (`cashier`)** | `cashier` | `cashier123` | `1111` | POS Selling, Tables, Customers, Shifts, Backups (Blocked from Owner/Admin routes) |

> Security Note: In production, rotate all default passwords/PINs and configure strong `JWT_SECRET` environment variables.

---

## Core API v1 Endpoints

- **Swagger UI**: `GET /api/v1/docs` (OpenAPI spec at `GET /api/v1/openapi.json`)
- **Auth**: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- **Owner Command**: `GET /api/v1/owner/dashboard`, `GET /api/v1/owner/reports/{daily|weekly|monthly|custom}`, `GET /api/v1/owner/orders`, `GET /api/v1/owner/inventory`, `GET /api/v1/owner/employees`, `GET /api/v1/owner/notifications`, `GET /api/v1/owner/devices/status`
- **POS & Sync**: `POST /api/v1/orders`, `PATCH /api/v1/orders/:id/status`, `POST /api/v1/inventory/adjust`, `POST /api/v1/sync/push`, `GET /api/v1/sync/pull`, `POST /api/v1/sync/acknowledge`, `POST /api/v1/printers/logs`

---

## Quick Start

### 1. Run Live Full-Stack POS & Cloud API (Port 3000)
```bash
npm install
npm run dev
```

### 2. Run Standalone Python FastAPI + PostgreSQL Backend
```bash
cd backend-fastapi
docker compose up -d --build
docker compose exec api alembic upgrade head
```

### 3. Build Desktop POS (Electron Windows)
```bash
npm run electron:pack
```

### 4. Build Android Owner App
Open `/android-owner-app` in Android Studio Ladybug+, configure `app/google-services.json` from `google-services.json.example`, and set your HTTPS cloud endpoint in Settings.

---

## Documentation
- [Android Integration Guide](docs/ANDROID_INTEGRATION_GUIDE.md)
- [Production Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Backup & Disaster Recovery Guide](docs/BACKUP_RECOVERY_GUIDE.md)
