import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.security import require_permission
from app.db.session import get_db
from app.models.all_models import (
    AuditLog,
    Device,
    Expense,
    Ingredient,
    Inventory,
    Notification,
    Order,
    Purchase,
    StockMovement,
    SyncLog,
    User,
)
from app.services.financial_service import compute_financial_summary

router = APIRouter(prefix="/owner", tags=["Owner Command Center"])


class DeviceRegisterBody(BaseModel):
    deviceId: str
    deviceName: str
    deviceType: str = "desktop_pos"
    branchId: str = "branch-1"


class DeviceHeartbeatBody(BaseModel):
    deviceId: str
    pendingOutboxCount: int = 0


class FcmTokenBody(BaseModel):
    deviceId: str
    fcmToken: str


def _day_bounds(offset_days: int = 0) -> tuple[datetime, datetime]:
    now = datetime.now(timezone.utc) + timedelta(days=offset_days)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    end = now.replace(hour=23, minute=59, second=59, microsecond=999999)
    return start, end


@router.get("/dashboard")
def owner_dashboard(
    branchId: Optional[str] = Query(default=None),
    _auth: dict = Depends(require_permission("owner:dashboard")),
    db: Session = Depends(get_db),
):
    today_start, today_end = _day_bounds(0)
    y_start, y_end = _day_bounds(-1)
    today = compute_financial_summary(db, today_start, today_end, branchId, "Today")
    yesterday = compute_financial_summary(db, y_start, y_end, branchId, "Yesterday")

    now = datetime.now(timezone.utc)
    devices = db.query(Device).all()
    for d in devices:
        d.status = "online" if d.last_seen_at and (now - d.last_seen_at).total_seconds() <= 120 else "offline"
    db.commit()

    pos_devices = [d for d in devices if d.device_type == "desktop_pos"]
    any_online = any(d.status == "online" for d in pos_devices)
    latest_sync = db.query(SyncLog).order_by(SyncLog.created_at.desc()).first()

    chart = []
    for idx in range(7):
        s, e = _day_bounds(idx - 6)
        m = compute_financial_summary(db, s, e, branchId, s.strftime("%Y-%m-%d"))
        chart.append({
            "date": s.strftime("%Y-%m-%d"),
            "netSales": m["netSales"],
            "ordersCount": m["ordersCount"],
            "expensesTotal": m["expensesTotal"],
        })

    delta = (
        round(((today["netSales"] - yesterday["netSales"]) / yesterday["netSales"]) * 100, 1)
        if yesterday["netSales"] > 0
        else (100.0 if today["netSales"] > 0 else 0.0)
    )
    unread_count = db.query(Notification).filter(Notification.read.is_(False)).count()

    return {
        "success": True,
        "data": {
            "today": today,
            "yesterday": yesterday,
            "yesterdayComparisonPercent": delta,
            "salesChart": chart,
            "posConnection": {
                "status": "no_devices_registered" if not pos_devices else ("online" if any_online else "offline"),
                "onlineDevicesCount": sum(1 for d in pos_devices if d.status == "online"),
                "totalPosDevices": len(pos_devices),
                "lastSuccessfulSyncAt": latest_sync.created_at.isoformat() if latest_sync else None,
                "offlineNotice": (
                    "الكاشير غير متصل حالياً؛ أي طلبات جديدة محلية لن تظهر هنا حتى عودة الإنترنت وإتمام المزامنة."
                    if pos_devices and not any_online
                    else None
                ),
            },
            "unreadNotificationsCount": unread_count,
        },
        "timestamp": now.isoformat(),
    }


@router.get("/sales")
def owner_sales(
    startDate: Optional[str] = None,
    endDate: Optional[str] = None,
    branchId: Optional[str] = None,
    _auth: dict = Depends(require_permission("owner:reports")),
    db: Session = Depends(get_db),
):
    s = datetime.fromisoformat(startDate) if startDate else _day_bounds(-30)[0]
    e = datetime.fromisoformat(endDate) if endDate else _day_bounds(0)[1]
    return {"success": True, "data": compute_financial_summary(db, s, e, branchId, "Sales Summary")}


@router.get("/reports/daily")
def report_daily(branchId: Optional[str] = None, _auth: dict = Depends(require_permission("owner:reports")), db: Session = Depends(get_db)):
    s, e = _day_bounds(0)
    return {"success": True, "data": compute_financial_summary(db, s, e, branchId, "Daily Report")}


@router.get("/reports/weekly")
def report_weekly(branchId: Optional[str] = None, _auth: dict = Depends(require_permission("owner:reports")), db: Session = Depends(get_db)):
    s, _ = _day_bounds(-6)
    _, e = _day_bounds(0)
    return {"success": True, "data": compute_financial_summary(db, s, e, branchId, "Weekly Report")}


@router.get("/reports/monthly")
def report_monthly(branchId: Optional[str] = None, _auth: dict = Depends(require_permission("owner:reports")), db: Session = Depends(get_db)):
    s, _ = _day_bounds(-29)
    _, e = _day_bounds(0)
    return {"success": True, "data": compute_financial_summary(db, s, e, branchId, "Monthly Report")}


@router.get("/reports/custom")
def report_custom(
    startDate: Optional[str] = None,
    endDate: Optional[str] = None,
    branchId: Optional[str] = None,
    _auth: dict = Depends(require_permission("owner:reports")),
    db: Session = Depends(get_db),
):
    s = datetime.fromisoformat(startDate) if startDate else _day_bounds(-7)[0]
    e = datetime.fromisoformat(endDate) if endDate else _day_bounds(0)[1]
    return {"success": True, "data": compute_financial_summary(db, s, e, branchId, "Custom Report")}


@router.get("/orders")
def owner_orders(
    status: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    _auth: dict = Depends(require_permission("owner:orders")),
    db: Session = Depends(get_db),
):
    q = db.query(Order)
    if status and status != "all":
        q = q.filter(Order.status == status)
    total = q.count()
    rows = q.order_by(Order.created_at.desc()).offset((page - 1) * limit).limit(limit).all()
    data = [
        {
            "id": o.id,
            "orderNumber": o.order_number,
            "type": o.order_type,
            "branchId": o.branch_id,
            "subtotal": float(o.subtotal or 0),
            "discountAmount": float(o.discount_amount or 0),
            "total": float(o.total or 0),
            "status": o.status,
            "paymentStatus": o.payment_status,
            "printStatus": o.print_status,
            "createdAt": o.created_at.isoformat() if o.created_at else None,
        }
        for o in rows
    ]
    return {
        "success": True,
        "data": data,
        "meta": {"page": page, "limit": limit, "total": total, "totalPages": max(1, (total + limit - 1) // limit)},
    }


@router.get("/inventory")
def owner_inventory(_auth: dict = Depends(require_permission("owner:inventory")), db: Session = Depends(get_db)):
    ingredients = db.query(Ingredient).filter(Ingredient.status != "archived").all()
    inv_map = {inv.ingredient_id: inv.current_stock for inv in db.query(Inventory).all()}
    serialized = [
        {
            "id": i.id,
            "name": i.name,
            "unit": i.unit,
            "minStock": i.min_stock,
            "costPerUnit": float(i.cost_per_unit or 0),
            "currentStock": float(inv_map.get(i.id, 0)),
        }
        for i in ingredients
    ]
    low_stock = [i for i in serialized if 0 < i["currentStock"] <= i["minStock"]]
    out_of_stock = [i for i in serialized if i["currentStock"] <= 0]
    movements = db.query(StockMovement).order_by(StockMovement.created_at.desc()).limit(100).all()
    purchases = db.query(Purchase).order_by(Purchase.created_at.desc()).limit(50).all()
    return {
        "success": True,
        "data": {
            "ingredients": serialized,
            "lowStockAlerts": low_stock,
            "outOfStockAlerts": out_of_stock,
            "recentMovements": [
                {
                    "id": m.id,
                    "ingredientId": m.ingredient_id,
                    "movementType": m.movement_type,
                    "quantityDelta": m.quantity_delta,
                    "newStock": m.new_stock,
                    "performedBy": m.performed_by,
                    "createdAt": m.created_at.isoformat() if m.created_at else None,
                }
                for m in movements
            ],
            "recentPurchasesCount": len(purchases),
        },
    }


@router.get("/employees")
def owner_employees(_auth: dict = Depends(require_permission("owner:employees")), db: Session = Depends(get_db)):
    users = db.query(User).all()
    out = []
    for u in users:
        orders = db.query(Order).filter(Order.cashier_id == u.id, ~Order.status.in_(["cancelled", "refunded"])).all()
        recent_logs = db.query(AuditLog).filter(AuditLog.user_id == u.id).order_by(AuditLog.timestamp.desc()).limit(10).all()
        out.append({
            "id": u.id,
            "name": u.name,
            "username": u.username,
            "role": u.role_code,
            "branchId": u.branch_id,
            "active": u.active,
            "ordersCount": len(orders),
            "totalSales": round(sum(float(o.total or 0) for o in orders), 2),
            "recentActivity": [{"action": a.action, "timestamp": a.timestamp.isoformat()} for a in recent_logs],
        })
    return {"success": True, "data": out}


@router.get("/expenses")
def owner_expenses(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    _auth: dict = Depends(require_permission("owner:expenses")),
    db: Session = Depends(get_db),
):
    q = db.query(Expense).order_by(Expense.created_at.desc())
    total = q.count()
    rows = q.offset((page - 1) * limit).limit(limit).all()
    return {
        "success": True,
        "data": [
            {
                "id": e.id,
                "title": e.title,
                "category": e.category,
                "amount": float(e.amount or 0),
                "notes": e.notes,
                "createdAt": e.created_at.isoformat() if e.created_at else None,
            }
            for e in rows
        ],
        "meta": {"page": page, "limit": limit, "total": total},
    }


@router.get("/notifications")
def owner_notifications(_auth: dict = Depends(require_permission("owner:notifications")), db: Session = Depends(get_db)):
    rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(100).all()
    return {
        "success": True,
        "data": [
            {
                "id": n.id,
                "type": n.type,
                "severity": n.severity,
                "titleAr": n.title_ar,
                "titleEn": n.title_en,
                "messageAr": n.message_ar,
                "messageEn": n.message_en,
                "read": n.read,
                "createdAt": n.created_at.isoformat() if n.created_at else None,
            }
            for n in rows
        ],
    }


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    _auth: dict = Depends(require_permission("owner:notifications")),
    db: Session = Depends(get_db),
):
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.read = True
    db.commit()
    return {"success": True, "data": {"id": notif.id, "read": True}}


@router.post("/notifications/device-token")
def register_fcm_token(
    body: FcmTokenBody,
    _auth: dict = Depends(require_permission("owner:notifications")),
    db: Session = Depends(get_db),
):
    dev = db.query(Device).filter(Device.device_id == body.deviceId).first()
    now = datetime.now(timezone.utc)
    if not dev:
        db.add(
            Device(
                id=f"dev-{uuid.uuid4()}",
                device_id=body.deviceId,
                device_name="EL BASHA OWNER Android",
                device_type="android_owner",
                branch_id="branch-1",
                fcm_token=body.fcmToken,
                status="online",
                last_seen_at=now,
            )
        )
    else:
        dev.fcm_token = body.fcmToken
        dev.status = "online"
        dev.last_seen_at = now
    db.commit()
    return {"success": True, "data": {"registered": True, "deviceId": body.deviceId}}


@router.get("/devices/status")
def devices_status(_auth: dict = Depends(require_permission("owner:dashboard")), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    devs = db.query(Device).all()
    return {
        "success": True,
        "data": [
            {
                "deviceId": d.device_id,
                "deviceName": d.device_name,
                "deviceType": d.device_type,
                "branchId": d.branch_id,
                "status": "online" if d.last_seen_at and (now - d.last_seen_at).total_seconds() <= 120 else "offline",
                "lastSeenAt": d.last_seen_at.isoformat() if d.last_seen_at else None,
                "lastSyncAt": d.last_sync_at.isoformat() if d.last_sync_at else None,
                "pendingOutboxCount": d.pending_outbox_count,
            }
            for d in devs
        ],
    }


@router.post("/devices/register")
def register_device(
    body: DeviceRegisterBody,
    _auth: dict = Depends(require_permission("orders:create")),
    db: Session = Depends(get_db),
):
    dev = db.query(Device).filter(Device.device_id == body.deviceId).first()
    now = datetime.now(timezone.utc)
    if not dev:
        dev = Device(
            id=f"dev-{uuid.uuid4()}",
            device_id=body.deviceId,
            device_name=body.deviceName,
            device_type=body.deviceType,
            branch_id=body.branchId,
            status="online",
            last_seen_at=now,
        )
        db.add(dev)
    else:
        dev.device_name = body.deviceName
        dev.device_type = body.deviceType
        dev.status = "online"
        dev.last_seen_at = now
    db.commit()
    return {"success": True, "data": {"deviceId": dev.device_id, "status": dev.status}}


@router.post("/devices/heartbeat")
def heartbeat(
    body: DeviceHeartbeatBody,
    _auth: dict = Depends(require_permission("orders:create")),
    db: Session = Depends(get_db),
):
    dev = db.query(Device).filter(Device.device_id == body.deviceId).first()
    now = datetime.now(timezone.utc)
    if not dev:
        dev = Device(
            id=f"dev-{uuid.uuid4()}",
            device_id=body.deviceId,
            device_name="Desktop POS",
            device_type="desktop_pos",
            branch_id="branch-1",
            status="online",
            last_seen_at=now,
            pending_outbox_count=body.pendingOutboxCount,
        )
        db.add(dev)
    else:
        dev.status = "online"
        dev.last_seen_at = now
        dev.pending_outbox_count = body.pendingOutboxCount
    db.commit()
    return {"success": True, "data": {"deviceId": dev.device_id, "status": "online"}}
