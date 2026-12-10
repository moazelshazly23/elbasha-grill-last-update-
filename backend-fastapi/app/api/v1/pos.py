import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.security import require_permission
from app.db.session import get_db
from app.models.all_models import (
    Category,
    Ingredient,
    Inventory,
    Offer,
    Order,
    OrderStatusHistory,
    PrinterJob,
    PrinterLog,
    Product,
    StockMovement,
)
from app.services.sync_service import create_order_idempotent

router = APIRouter(tags=["POS Operations"])


class StatusUpdateBody(BaseModel):
    status: str
    reason: Optional[str] = None


class InventoryAdjustBody(BaseModel):
    ingredientId: str
    quantityDelta: float
    movementType: str = "adjustment"
    notes: Optional[str] = None
    branchId: str = "branch-1"


@router.get("/categories")
def list_categories(_auth: dict = Depends(require_permission("orders:read")), db: Session = Depends(get_db)):
    rows = db.query(Category).order_by(Category.sort_order.asc()).all()
    return {
        "success": True,
        "data": [
            {
                "id": c.id,
                "nameAr": c.name_ar,
                "nameEn": c.name_en,
                "icon": c.icon,
                "color": c.color,
                "sortOrder": c.sort_order,
                "active": c.active,
            }
            for c in rows
        ],
    }


@router.get("/products")
def list_products(_auth: dict = Depends(require_permission("orders:read")), db: Session = Depends(get_db)):
    rows = db.query(Product).filter(Product.is_active.is_(True)).all()
    return {
        "success": True,
        "data": [
            {
                "id": p.id,
                "categoryId": p.category_id,
                "sku": p.sku,
                "nameAr": p.name_ar,
                "nameEn": p.name_en,
                "price": float(p.price or 0),
                "costPrice": float(p.cost_price or 0),
                "available": p.available,
                "kitchenStation": p.kitchen_station,
            }
            for p in rows
        ],
    }


@router.get("/offers")
def list_offers(activeOnly: bool = False, _auth: dict = Depends(require_permission("orders:read")), db: Session = Depends(get_db)):
    q = db.query(Offer)
    if activeOnly:
        q = q.filter(Offer.status == "active")
    rows = q.order_by(Offer.sort_order.asc()).all()
    return {
        "success": True,
        "data": [
            {
                "id": o.id,
                "nameAr": o.name_ar,
                "nameEn": o.name_en,
                "originalPrice": float(o.original_price or 0),
                "offerPrice": float(o.offer_price or 0),
                "status": o.status,
                "sortOrder": o.sort_order,
            }
            for o in rows
        ],
    }


@router.post("/orders", status_code=201)
def create_order(
    payload: Dict[str, Any],
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    x_device_id: Optional[str] = Header(default="desktop-pos", alias="X-Device-Id"),
    auth: dict = Depends(require_permission("orders:create")),
    db: Session = Depends(get_db),
):
    merged = {**payload}
    if idempotency_key and not merged.get("idempotencyKey"):
        merged["idempotencyKey"] = idempotency_key
    order, dup, movements = create_order_idempotent(
        db, merged, auth["sub"], auth.get("name", "Cashier"), x_device_id or "desktop-pos"
    )
    db.commit()
    return {
        "success": True,
        "data": {
            "order": {
                "id": order.id,
                "orderNumber": order.order_number,
                "total": float(order.total or 0),
                "status": order.status,
                "idempotencyKey": order.idempotency_key,
            },
            "duplicate": dup,
            "stockMovementsCount": len(movements),
        },
    }


@router.patch("/orders/{order_id}/status")
def update_order_status(
    order_id: str,
    body: StatusUpdateBody,
    auth: dict = Depends(require_permission("orders:read")),
    db: Session = Depends(get_db),
):
    if body.status == "cancelled" and auth.get("role") not in ("super_admin", "owner", "admin", "manager"):
        raise HTTPException(status_code=403, detail="Only Manager/Admin/Owner can cancel orders")
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    prev = order.status
    order.status = body.status
    db.add(
        OrderStatusHistory(
            id=f"osh-{uuid.uuid4()}",
            order_id=order.id,
            previous_status=prev,
            new_status=body.status,
            changed_by_user_id=auth["sub"],
            reason=body.reason,
        )
    )
    db.commit()
    return {"success": True, "data": {"id": order.id, "status": order.status}}


@router.post("/inventory/adjust")
def adjust_inventory(
    body: InventoryAdjustBody,
    auth: dict = Depends(require_permission("inventory:adjust")),
    db: Session = Depends(get_db),
):
    ing = db.query(Ingredient).filter(Ingredient.id == body.ingredientId).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")
    inv = (
        db.query(Inventory)
        .filter(Inventory.branch_id == body.branchId, Inventory.ingredient_id == body.ingredientId)
        .first()
    )
    if not inv:
        inv = Inventory(id=f"inv-{uuid.uuid4()}", branch_id=body.branchId, ingredient_id=ing.id, current_stock=0)
        db.add(inv)
        db.flush()
    prev = float(inv.current_stock or 0)
    nxt = round(prev + body.quantityDelta, 3)
    inv.current_stock = nxt
    mv = StockMovement(
        id=f"sm-{uuid.uuid4()}",
        branch_id=body.branchId,
        ingredient_id=ing.id,
        movement_type=body.movementType,
        quantity_delta=body.quantityDelta,
        previous_stock=prev,
        new_stock=nxt,
        unit_cost=float(ing.cost_per_unit or 0),
        reference_type="manual",
        reference_id=f"adj-{int(datetime.now(timezone.utc).timestamp())}",
        performed_by=auth.get("name", "Manager"),
        notes=body.notes,
    )
    db.add(mv)
    db.commit()
    return {"success": True, "data": {"ingredientId": ing.id, "previousStock": prev, "newStock": nxt}}


@router.get("/printers/logs")
def list_printer_logs(_auth: dict = Depends(require_permission("printers:manage")), db: Session = Depends(get_db)):
    jobs = db.query(PrinterJob).order_by(PrinterJob.created_at.desc()).limit(100).all()
    logs = db.query(PrinterLog).order_by(PrinterLog.created_at.desc()).limit(150).all()
    return {
        "success": True,
        "data": {
            "jobs": [{"id": j.id, "orderId": j.order_id, "status": j.status, "printerName": j.printer_name} for j in jobs],
            "logs": [{"id": l.id, "jobId": l.job_id, "event": l.event, "details": l.details} for l in logs],
        },
    }
