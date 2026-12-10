# Backup & Disaster Recovery Guide — EL BASHA GRILL

## 1. Central PostgreSQL Automated Backups (`backend-fastapi`)
Run daily encrypted backups via cron on the cloud server:
```bash
#!/usr/bin/env bash
STAMP=$(date +%Y%m%d_%H%M%S)
mkdir -p /var/backups/elbasha
docker compose -f /opt/elbasha/backend-fastapi/docker-compose.yml exec -T postgres \
  pg_dump -U elbasha -Fc elbasha_grill > "/var/backups/elbasha/elbasha_${STAMP}.dump"
find /var/backups/elbasha -type f -name "*.dump" -mtime +30 -delete
```
**Restore:**
```bash
cat elbasha_YYYYMMDD_HHMMSS.dump | docker compose exec -T postgres \
  pg_restore -U elbasha -d elbasha_grill --clean --if-exists
```

---

## 2. Node Central State Backups (`data/cloud_central_state.json`)
- All writes go through temp-file rename (`cloud_central_state.json.tmp` -> `cloud_central_state.json`) to prevent partial corruption on power loss.
- Archive `data/` directory nightly to off-site object storage.

---

## 3. Offline POS Outbox Recovery
- Every order, expense, shift, and product edit made offline in the POS is assigned a deterministic UUID `operationId` and `idempotencyKey` inside `basha_pos_sync_queue_v2`.
- Orders remain flagged as `local_pending` until `/api/v1/sync/push` returns HTTP 200 ACK.
- If a POS terminal loses power mid-sync, the Outbox replays safely on restart: the backend checks `processed_idempotency_keys` and returns `duplicate_ignored` without duplicating orders or double-deducting recipe ingredients.
- Manual export/restore is available at any time inside **POS -> Backup Manager** (JSON export & Google Drive snapshot).
