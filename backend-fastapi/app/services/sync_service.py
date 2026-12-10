import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple
from sqlalchemy.orm import Session
from app.models.all_models import (
    Category,
    Customer,
    Device,
    Expense,
    Ingredient,
    Inventory,
    Notification,
    Offer,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
    Product,
    Recipe,
    StockMovement,
    SyncLog,
)


def create_order_idempotent(
    db: Session,
    payload: Dict[str, Any],
    actor_user_id: str,
    actor_name: str,
    device_id: str = "desktop-pos",
) -> Tuple[Order, bool, List[StockMovement]]:
    """
    Create or synchronize a POS order inside a single transaction.
    Enforces strict idempotency via idempotency_key so duplicate retries
    NEVER create duplicate orders or deduct inventory twice.
    """
    idem_key = str(payload.get("idempotencyKey") or payload.get("id") or f"idem-{uuid.uuid4()}")
    existing = db.query(Order).filter(Order.idempotency_key == idem_key).first()
    if existing:
        return existing, True, []

    order_id = str(payload.get("id") or f"ord-{uuid.uuid4()}")
    existing_by_id = db.query(Order).filter(Order.id == order_id).first()
    if existing_by_id:
        return existing_by_id, True, []

    branch_id = str(payload.get("branchId") or "branch-1")
    now = datetime.now(timezone.utc)
    raw_items = payload.get("items") or []

    computed_subtotal = 0.0
    order_items: List[OrderItem] = []
    for raw in raw_items:
        qty = float(raw.get("quantity") or 1)
        unit_price = float(raw.get("unitPrice") or 0)
        cost_price = float(raw.get("costPrice") or 0)
        item_total = float(raw.get("itemTotal") or round(unit_price * qty, 2))
        computed_subtotal += item_total
        order_items.append(
            OrderItem(
                id=str(raw.get("id") or f"oi-{uuid.uuid4()}"),
                order_id=order_id,
                product_id=raw.get("productId") if raw.get("itemType") != "offer" else None,
                offer_id=raw.get("offerId"),
                product_name_ar=str(raw.get("productNameAr") or raw.get("name") or "Item"),
                unit_price=unit_price,
                cost_price=cost_price,
                quantity=qty,
                item_total=item_total,
                notes=raw.get("notes"),
            )
        )

    subtotal = float(payload.get("subtotal") if payload.get("subtotal") is not None else round(computed_subtotal, 2))
    discount = float(payload.get("discountAmount") or 0)
    delivery_fee = float(payload.get("deliveryFee") or 0)
    total = float(
        payload.get("total")
        if payload.get("total") is not None
        else max(0.0, round(subtotal - discount + delivery_fee, 2))
    )

    raw_payments = payload.get("payments") or []
    paid_amount = float(
        payload.get("paidAmount")
        if payload.get("paidAmount") is not None
        else sum(float(p.get("amount") or 0) for p in raw_payments)
    )

    order = Order(
        id=order_id,
        idempotency_key=idem_key,
        order_number=str(payload.get("orderNumber") or f"#{db.query(Order).count() + 1001}"),
        order_type=str(payload.get("type") or payload.get("orderType") or "dine_in"),
        branch_id=branch_id,
        cashier_id=str(payload.get("cashierId") or actor_user_id),
        table_id=payload.get("tableId"),
        customer_id=payload.get("customerId"),
        subtotal=subtotal,
        discount_amount=discount,
        delivery_fee=delivery_fee,
        total=total,
        paid_amount=paid_amount,
        status=str(payload.get("status") or "confirmed"),
        payment_status=str(
            payload.get("paymentStatus") or ("paid" if paid_amount >= total and total > 0 else "unpaid")
        ),
        print_status=str(payload.get("printStatus") or "pending"),
        source_device_id=device_id,
        notes=payload.get("notes"),
        created_at=now,
        updated_at=now,
        synced_at=now,
    )
    db.add(order)
    for oi in order_items:
        db.add(oi)

    for pay in raw_payments:
        db.add(
            Payment(
                id=str(pay.get("id") or f"pay-{uuid.uuid4()}"),
                order_id=order_id,
                method=str(pay.get("method") or "cash"),
                amount=float(pay.get("amount") or 0),
                reference=pay.get("reference"),
                created_at=now,
            )
        )

    db.add(
        OrderStatusHistory(
            id=f"osh-{uuid.uuid4()}",
            order_id=order_id,
            previous_status=None,
            new_status=order.status,
            changed_by_user_id=actor_user_id,
            reason="Initial sync/create",
            created_at=now,
        )
    )

    # Atomic recipe inventory deduction (runs ONLY on first commit of idempotency_key)
    movements: List[StockMovement] = []
    for raw in raw_items:
        qty = float(raw.get("quantity") or 1)
        if raw.get("itemType") == "offer" and raw.get("offerComponents"):
            targets = [
                (comp["productId"], float(comp.get("quantity", 1)) * qty)
                for comp in raw["offerComponents"]
            ]
        else:
            targets = [(raw.get("productId"), qty)]

        for pid, target_qty in targets:
            if not pid:
                continue
            recipe = db.query(Recipe).filter(Recipe.product_id == pid).first()
            if not recipe or not recipe.items_json:
                continue
            for r_item in recipe.items_json:
                ing_id = r_item.get("ingredientId")
                deduct_qty = round(float(r_item.get("quantity") or 0) * target_qty, 3)
                if not ing_id or deduct_qty <= 0:
                    continue
                inv = (
                    db.query(Inventory)
                    .filter(Inventory.branch_id == branch_id, Inventory.ingredient_id == ing_id)
                    .first()
                )
                if not inv:
                    inv = Inventory(
                        id=f"inv-{uuid.uuid4()}",
                        branch_id=branch_id,
                        ingredient_id=ing_id,
                        current_stock=0.0,
                    )
                    db.add(inv)
                    db.flush()
                prev = float(inv.current_stock or 0)
                nxt = round(prev - deduct_qty, 3)
                inv.current_stock = nxt
                ing = db.query(Ingredient).filter(Ingredient.id == ing_id).first()
                mv = StockMovement(
                    id=f"sm-{uuid.uuid4()}",
                    branch_id=branch_id,
                    ingredient_id=ing_id,
                    movement_type="sale_deduction",
                    quantity_delta=-deduct_qty,
                    previous_stock=prev,
                    new_stock=nxt,
                    unit_cost=float(ing.cost_per_unit) if ing else 0.0,
                    reference_type="order",
                    reference_id=order_id,
                    idempotency_key=idem_key,
                    performed_by=actor_name,
                    notes=f"Auto deduction for order {order.order_number}",
                    created_at=now,
                )
                db.add(mv)
                movements.append(mv)

                if ing and nxt <= float(ing.min_stock or 0):
                    severity = "critical" if nxt <= 0 else "warning"
                    notif_type = "out_of_stock" if nxt <= 0 else "low_stock"
                    db.add(
                        Notification(
                            id=f"notif-{uuid.uuid4()}",
                            type=notif_type,
                            severity=severity,
                            title_ar=f"تنبيه مخزون: {ing.name}",
                            title_en=f"Stock alert: {ing.name}",
                            message_ar=f"الرصيد الحالي {nxt} {ing.unit}",
                            message_en=f"Current balance {nxt} {ing.unit}",
                            branch_id=branch_id,
                            reference_id=ing.id,
                            created_at=now,
                        )
                    )

    db.add(
        Notification(
            id=f"notif-{uuid.uuid4()}",
            type="new_order",
            severity="info",
            title_ar=f"طلب جديد {order.order_number}",
            title_en=f"New Order {order.order_number}",
            message_ar=f"الإجمالي {total:.2f} ج.م",
            message_en=f"Total {total:.2f} EGP",
            branch_id=branch_id,
            reference_id=order.id,
            created_at=now,
        )
    )

    db.flush()
    return order, False, movements


def process_outbox_batch(
    db: Session,
    device_id: str,
    operations: List[Dict[str, Any]],
    actor_user_id: str,
    actor_name: str,
) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    now = datetime.now(timezone.utc)

    for op in operations:
        op_id = str(op.get("operationId") or op.get("id") or uuid.uuid4())
        idem_key = str(op.get("idempotencyKey") or f"{op.get('entity')}:{op.get('entityId')}:{op.get('action')}")
        entity = str(op.get("entity") or "")
        entity_id = str(op.get("entityId") or "")
        action = str(op.get("action") or "create")
        payload = op.get("payload") or {}

        already = (
            db.query(SyncLog)
            .filter(SyncLog.idempotency_key == idem_key, SyncLog.status.in_(["synced", "duplicate_ignored"]))
            .first()
        )
        if already and entity != "orders":
            results.append({
                "operationId": op_id,
                "idempotencyKey": idem_key,
                "entity": entity,
                "entityId": entity_id,
                "status": "duplicate_ignored",
                "message": "Already processed earlier",
            })
            continue

        try:
            status_val = "synced"
            msg = f"{entity} synced"
            if entity == "orders" and action == "create":
                order, dup, _ = create_order_idempotent(
                    db, {**payload, "id": entity_id, "idempotencyKey": idem_key}, actor_user_id, actor_name, device_id
                )
                status_val = "duplicate_ignored" if dup else "synced"
                msg = "Duplicate order ignored" if dup else "Order committed and stock deducted once"
                entity_id = order.id
            elif entity == "orders" and action == "update":
                order = db.query(Order).filter(Order.id == entity_id).first()
                if order and payload.get("status"):
                    prev = order.status
                    order.status = payload["status"]
                    db.add(
                        OrderStatusHistory(
                            id=f"osh-{uuid.uuid4()}",
                            order_id=order.id,
                            previous_status=prev,
                            new_status=order.status,
                            changed_by_user_id=actor_user_id,
                            reason="Synced status update",
                            created_at=now,
                        )
                    )
                msg = "Order status reconciled"
            elif entity == "expenses" and payload:
                exists = db.query(Expense).filter(Expense.id == entity_id).first()
                if not exists:
                    db.add(
                        Expense(
                            id=entity_id,
                            idempotency_key=idem_key,
                            branch_id=str(payload.get("branchId") or "branch-1"),
                            user_id=str(payload.get("userId") or actor_user_id),
                            title=str(payload.get("title") or payload.get("category") or "Expense"),
                            category=str(payload.get("category") or "General"),
                            amount=float(payload.get("amount") or 0),
                            paid_from_drawer=bool(payload.get("paidFromDrawer", True)),
                            notes=payload.get("notes"),
                            created_at=now,
                        )
                    )
                else:
                    status_val = "duplicate_ignored"
                    msg = "Expense already synced"
            elif entity == "categories" and payload:
                cat = db.query(Category).filter(Category.id == entity_id).first()
                if not cat:
                    db.add(
                        Category(
                            id=entity_id,
                            name_ar=str(payload.get("nameAr") or "Category"),
                            name_en=str(payload.get("nameEn") or "Category"),
                            icon=str(payload.get("icon") or "flame"),
                            color=str(payload.get("color") or "#8B1E1E"),
                            sort_order=int(payload.get("sortOrder") or 0),
                        )
                    )
            elif entity == "products" and payload:
                prod = db.query(Product).filter(Product.id == entity_id).first()
                if not prod:
                    db.add(
                        Product(
                            id=entity_id,
                            category_id=str(payload.get("categoryId") or "general"),
                            sku=str(payload.get("sku") or entity_id),
                            name_ar=str(payload.get("nameAr") or "Product"),
                            name_en=str(payload.get("nameEn") or "Product"),
                            price=float(payload.get("price") or 0),
                            cost_price=float(payload.get("costPrice") or 0),
                        )
                    )
            elif entity == "offers" and payload:
                off = db.query(Offer).filter(Offer.id == entity_id).first()
                if not off:
                    db.add(
                        Offer(
                            id=entity_id,
                            name_ar=str(payload.get("nameAr") or "Offer"),
                            name_en=str(payload.get("nameEn") or "Offer"),
                            original_price=float(payload.get("originalPrice") or 0),
                            offer_price=float(payload.get("offerPrice") or 0),
                            status=str(payload.get("status") or "active"),
                        )
                    )
            elif entity == "customers" and payload:
                cust = db.query(Customer).filter(Customer.phone == payload.get("phone")).first()
                if not cust and payload.get("phone"):
                    db.add(
                        Customer(
                            id=entity_id,
                            name=str(payload.get("name") or "Customer"),
                            phone=str(payload.get("phone")),
                            address=payload.get("address"),
                        )
                    )

            db.add(
                SyncLog(
                    id=f"slog-{uuid.uuid4()}",
                    operation_id=op_id,
                    idempotency_key=idem_key,
                    device_id=device_id,
                    entity=entity,
                    entity_id=entity_id,
                    action=action,
                    status=status_val,
                    message=msg,
                    created_at=now,
                )
            )
            results.append({
                "operationId": op_id,
                "idempotencyKey": idem_key,
                "entity": entity,
                "entityId": entity_id,
                "status": status_val,
                "message": msg,
            })
        except Exception as exc:
            results.append({
                "operationId": op_id,
                "idempotencyKey": idem_key,
                "entity": entity,
                "entityId": entity_id,
                "status": "failed",
                "message": str(exc),
            })

    dev = db.query(Device).filter(Device.device_id == device_id).first()
    if dev:
        dev.last_sync_at = now
        dev.last_seen_at = now
        dev.status = "online"

    db.commit()
    return results
