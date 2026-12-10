from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.security import require_permission
from app.db.session import get_db
from app.models.all_models import Category, Device, Ingredient, Offer, Order, Product, SyncLog
from app.services.sync_service import process_outbox_batch

router = APIRouter(prefix="/sync", tags=["Synchronization Engine"])


class SyncPushBody(BaseModel):
    deviceId: str = "desktop-pos"
    operations: List[Dict[str, Any]] = []


class SyncAckBody(BaseModel):
    deviceId: str = "desktop-pos"
    operationIds: List[str] = []


@router.post("/push")
def sync_push(
    body: SyncPushBody,
    auth: dict = Depends(require_permission("sync:push")),
    db: Session = Depends(get_db),
):
    results = process_outbox_batch(
        db,
        body.deviceId,
        body.operations,
        auth["sub"],
        auth.get("name", "POS"),
    )
    return {
        "success": True,
        "data": {
            "deviceId": body.deviceId,
            "processedCount": len(results),
            "syncedCount": sum(1 for r in results if r["status"] in ("synced", "duplicate_ignored")),
            "failedCount": sum(1 for r in results if r["status"] == "failed"),
            "results": results,
            "syncedAt": datetime.now(timezone.utc).isoformat(),
        },
    }


@router.get("/pull")
def sync_pull(
    since: Optional[str] = Query(default=None),
    _auth: dict = Depends(require_permission("sync:pull")),
    db: Session = Depends(get_db),
):
    categories = db.query(Category).all()
    products = db.query(Product).all()
    offers = db.query(Offer).all()
    ingredients = db.query(Ingredient).all()
    orders_q = db.query(Order)
    if since:
        dt = datetime.fromisoformat(since)
        orders_q = orders_q.filter(Order.updated_at >= dt)
    orders = orders_q.order_by(Order.created_at.desc()).limit(200).all()

    return {
        "success": True,
        "data": {
            "serverTime": datetime.now(timezone.utc).isoformat(),
            "categories": [{"id": c.id, "nameAr": c.name_ar, "nameEn": c.name_en} for c in categories],
            "products": [{"id": p.id, "nameAr": p.name_ar, "price": float(p.price)} for p in products],
            "offers": [{"id": o.id, "nameAr": o.name_ar, "offerPrice": float(o.offer_price)} for o in offers],
            "ingredientsCount": len(ingredients),
            "orders": [{"id": o.id, "orderNumber": o.order_number, "status": o.status} for o in orders],
        },
    }


@router.get("/status")
def sync_status(_auth: dict = Depends(require_permission("orders:read")), db: Session = Depends(get_db)):
    devs = db.query(Device).all()
    logs = db.query(SyncLog).order_by(SyncLog.created_at.desc()).limit(100).all()
    return {
        "success": True,
        "data": {
            "devices": [{"deviceId": d.device_id, "status": d.status, "pendingOutboxCount": d.pending_outbox_count} for d in devs],
            "recentLogs": [{"id": l.id, "entity": l.entity, "status": l.status, "createdAt": l.created_at.isoformat()} for l in logs],
        },
    }


@router.post("/acknowledge")
def sync_ack(body: SyncAckBody, _auth: dict = Depends(require_permission("sync:push")), db: Session = Depends(get_db)):
    dev = db.query(Device).filter(Device.device_id == body.deviceId).first()
    if dev:
        dev.pending_outbox_count = 0
        dev.last_sync_at = datetime.now(timezone.utc)
        db.commit()
    return {"success": True, "data": {"acknowledged": len(body.operationIds), "deviceId": body.deviceId}}
