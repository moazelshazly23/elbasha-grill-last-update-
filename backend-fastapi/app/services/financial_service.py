from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.all_models import Expense, Order, OrderItem, Payment, Recipe, Ingredient


def compute_financial_summary(
    db: Session,
    start_dt: datetime,
    end_dt: datetime,
    branch_id: Optional[str] = None,
    period_label: str = "Report",
) -> dict:
    order_q = db.query(Order).filter(Order.created_at >= start_dt, Order.created_at <= end_dt)
    exp_q = db.query(Expense).filter(Expense.created_at >= start_dt, Expense.created_at <= end_dt)
    if branch_id:
        order_q = order_q.filter(Order.branch_id == branch_id)
        exp_q = exp_q.filter(Expense.branch_id == branch_id)

    orders = order_q.all()
    expenses = exp_q.all()

    valid = [o for o in orders if o.status not in ("cancelled", "refunded")]
    cancelled = [o for o in orders if o.status == "cancelled"]
    refunded = [o for o in orders if o.status == "refunded"]
    completed = [o for o in valid if o.status == "completed"]
    active = [o for o in valid if o.status != "completed"]

    gross_sales = round(sum(float(o.subtotal or 0) + float(o.delivery_fee or 0) for o in valid), 2)
    discounts_total = round(sum(float(o.discount_amount or 0) for o in valid), 2)
    net_sales = round(sum(float(o.total or 0) for o in valid), 2)
    refunds_total = round(sum(float(o.total or 0) for o in refunded), 2)
    expenses_total = round(sum(float(e.amount or 0) for e in expenses), 2)

    cash_collected = 0.0
    electronic_collected = 0.0
    sales_by_payment = {"cash": 0.0, "card": 0.0, "instapay": 0.0, "bank_transfer": 0.0, "other": 0.0}
    sales_by_type = {}

    cogs_total = 0.0
    missing_cost_items = 0

    for o in valid:
        t = sales_by_type.setdefault(o.order_type, {"count": 0, "total": 0.0})
        t["count"] += 1
        t["total"] = round(t["total"] + float(o.total or 0), 2)

        payments = db.query(Payment).filter(Payment.order_id == o.id).all()
        for p in payments:
            amt = float(p.amount or 0)
            sales_by_payment[p.method] = round(sales_by_payment.get(p.method, 0.0) + amt, 2)
            if p.method == "cash":
                cash_collected += amt
            else:
                electronic_collected += amt

        items = db.query(OrderItem).filter(OrderItem.order_id == o.id).all()
        for item in items:
            unit_cost = float(item.cost_price or 0)
            if unit_cost <= 0 and item.product_id:
                rec = db.query(Recipe).filter(Recipe.product_id == item.product_id).first()
                if rec and rec.items_json:
                    unit_cost = sum(
                        float(
                            (db.query(Ingredient).filter(Ingredient.id == r["ingredientId"]).first() or Ingredient(cost_per_unit=0)).cost_per_unit
                        ) * float(r["quantity"])
                        for r in rec.items_json
                    )
            if unit_cost <= 0:
                missing_cost_items += 1
            cogs_total += unit_cost * float(item.quantity or 0)

    cogs_total = round(cogs_total, 2)
    gross_profit = round(net_sales - cogs_total, 2)
    est_net_profit = round(gross_profit - expenses_total, 2)
    avg_order = round(net_sales / len(valid), 2) if valid else 0.0
    incomplete = missing_cost_items > 0 or (len(valid) > 0 and cogs_total == 0)

    return {
        "periodLabel": period_label,
        "startDate": start_dt.isoformat(),
        "endDate": end_dt.isoformat(),
        "ordersCount": len(orders),
        "completedOrdersCount": len(completed),
        "activeOrdersCount": len(active),
        "cancelledOrdersCount": len(cancelled),
        "refundedOrdersCount": len(refunded),
        "grossSales": gross_sales,
        "discountsTotal": discounts_total,
        "netSales": net_sales,
        "cashCollected": round(cash_collected, 2),
        "electronicCollected": round(electronic_collected, 2),
        "refundsTotal": refunds_total,
        "expensesTotal": expenses_total,
        "cogsTotal": cogs_total,
        "grossProfit": gross_profit,
        "estimatedNetProfit": est_net_profit,
        "averageOrderValue": avg_order,
        "hasIncompleteCostData": incomplete,
        "missingCostItemsCount": missing_cost_items,
        "missingCostWarning": (
            f"Warning: {missing_cost_items} line items lack recipe/cost data; net profit is an estimate."
            if incomplete else None
        ),
        "salesByOrderType": sales_by_type,
        "salesByPaymentMethod": sales_by_payment,
    }
