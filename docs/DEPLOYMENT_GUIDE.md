# Production Deployment Guide — EL BASHA GRILL Ecosystem

## 1. Central Cloud Backend (Ubuntu VPS + Docker + PostgreSQL + FastAPI)

### Prerequisites
- Ubuntu 22.04 / 24.04 LTS VPS
- Docker Engine & Docker Compose v2
- Domain name pointed to VPS IP (e.g., `api.elbashagrill.com`)

### Deploy Steps
```bash
cd backend-fastapi
cp .env.example .env
# Edit .env with strong JWT_SECRET, PostgreSQL password, and Firebase Admin credentials path
docker compose up -d --build
docker compose exec api alembic upgrade head
```

### Nginx Reverse Proxy + Let's Encrypt SSL
```nginx
server {
    listen 80;
    server_name api.elbashagrill.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.elbashagrill.com;

    ssl_certificate /etc/letsencrypt/live/api.elbashagrill.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.elbashagrill.com/privkey.pem;

    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```
Enable TLS via Certbot:
```bash
sudo certbot --nginx -d api.elbashagrill.com
```

---

## 2. Node.js Unified Preview / Edge Server
If deploying the Node.js Express + Vite full-stack app directly:
```bash
npm install
npm run build
NODE_ENV=production PORT=3000 npm start
```
Persistent cloud state writes atomically to `data/cloud_central_state.json`, alongside optional Firebase Firestore cloud backup snapshots configured via `/firebase-applet-config.json`.

---

## 3. Desktop POS (Windows Electron + 80mm Kitchen Thermal Printer)
1. Configure central HTTPS API URL in Settings -> Cloud Sync or `localStorage['elbasha_v1_api_base']`.
2. Build Windows installer:
   ```bash
   npm run electron:pack
   ```
3. Configure shared 80mm kitchen thermal printer (USB or TCP/IP LAN port `9100`) in **Settings -> Printers**. Order saving is strictly non-blocking if a printer disconnects.
