import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.db.session import Base


def utcnow():
    return datetime.now(timezone.utc)


def new_uuid():
    return str(uuid.uuid4())


class Role(Base):
    __tablename__ = "roles"
    id = Column(String(36), primary_key=True, default=new_uuid)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Permission(Base):
    __tablename__ = "permissions"
    id = Column(String(36), primary_key=True, default=new_uuid)
    code = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(String(255))


class Branch(Base):
    __tablename__ = "branches"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(150), nullable=False)
    name_en = Column(String(150))
    address = Column(String(300), default="")
    phone = Column(String(40), default="")
    is_main = Column(Boolean, default=False)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class RestaurantSetting(Base):
    __tablename__ = "restaurant_settings"
    id = Column(String(36), primary_key=True, default=new_uuid)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=True)
    name = Column(String(150), nullable=False, default="مشويات الباشا")
    english_name = Column(String(150), nullable=False, default="EL BASHA GRILL")
    slogan = Column(String(250), default="مشويات الباشا ... انت الباشا")
    currency = Column(String(20), default="ج.م")
    primary_color = Column(String(20), default="#8B1E1E")
    secondary_color = Column(String(20), default="#5E1111")
    background_color = Column(String(20), default="#FFFFFF")
    accent_color = Column(String(20), default="#B8860B")
    kitchen_printer_name = Column(String(150), default="Rongta RP350 (Kitchen - 80mm)")
    paper_width = Column(String(10), default="80mm")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class User(Base):
    __tablename__ = "users"
    id = Column(String(36), primary_key=True, default=new_uuid)
    username = Column(String(80), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    email = Column(String(150), unique=True, nullable=True)
    phone = Column(String(40), nullable=True)
    role_id = Column(String(36), ForeignKey("roles.id"), nullable=True)
    role_code = Column(String(50), nullable=False, default="cashier", index=True)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    password_hash = Column(String(255), nullable=False)
    pin_hash = Column(String(255), nullable=True)
    permissions = Column(JSON, default=list)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Employee(Base):
    __tablename__ = "employees"
    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), unique=True, nullable=False)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    job_title = Column(String(100), nullable=False)
    hire_date = Column(DateTime(timezone=True), default=utcnow)
    active = Column(Boolean, default=True)


class Device(Base):
    __tablename__ = "devices"
    id = Column(String(36), primary_key=True, default=new_uuid)
    device_id = Column(String(120), unique=True, nullable=False, index=True)
    device_name = Column(String(150), nullable=False)
    device_type = Column(String(50), nullable=False)  # desktop_pos | android_owner | admin_web
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    fcm_token = Column(String(512), nullable=True)
    status = Column(String(20), default="online")
    last_seen_at = Column(DateTime(timezone=True), default=utcnow)
    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    pending_outbox_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class DeviceSession(Base):
    __tablename__ = "device_sessions"
    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    device_id = Column(String(120), nullable=False, index=True)
    refresh_token_hash = Column(String(128), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, default=False)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Category(Base):
    __tablename__ = "categories"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name_ar = Column(String(150), nullable=False)
    name_en = Column(String(150), nullable=False)
    icon = Column(String(60), default="flame")
    color = Column(String(20), default="#8B1E1E")
    sort_order = Column(Integer, default=0)
    active = Column(Boolean, default=True)


class Product(Base):
    __tablename__ = "products"
    id = Column(String(36), primary_key=True, default=new_uuid)
    category_id = Column(String(36), ForeignKey("categories.id"), nullable=False, index=True)
    sku = Column(String(80), unique=True, nullable=False)
    name_ar = Column(String(180), nullable=False)
    name_en = Column(String(180), nullable=False)
    price = Column(Numeric(12, 2), nullable=False)
    cost_price = Column(Numeric(12, 2), default=0)
    image_url = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    available = Column(Boolean, default=True)
    prep_time_minutes = Column(Integer, default=15)
    kitchen_station = Column(String(80), default="GRILL_STATION")
    track_inventory = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ProductVariant(Base):
    __tablename__ = "product_variants"
    id = Column(String(36), primary_key=True, default=new_uuid)
    product_id = Column(String(36), ForeignKey("products.id"), nullable=False, index=True)
    name_ar = Column(String(120), nullable=False)
    name_en = Column(String(120))
    price_delta = Column(Numeric(12, 2), default=0)


class Supplier(Base):
    __tablename__ = "suppliers"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(150), nullable=False)
    phone = Column(String(40), nullable=False)
    company = Column(String(150))
    address = Column(String(250))
    category = Column(String(100), default="عام")
    balance = Column(Numeric(12, 2), default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Ingredient(Base):
    __tablename__ = "ingredients"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(150), nullable=False)
    name_en = Column(String(150))
    unit = Column(String(30), nullable=False)
    min_stock = Column(Float, default=0)
    cost_per_unit = Column(Numeric(12, 2), default=0)
    supplier_id = Column(String(36), ForeignKey("suppliers.id"), nullable=True)
    status = Column(String(20), default="active")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Inventory(Base):
    __tablename__ = "inventory"
    id = Column(String(36), primary_key=True, default=new_uuid)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False, index=True)
    ingredient_id = Column(String(36), ForeignKey("ingredients.id"), nullable=False, index=True)
    current_stock = Column(Float, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Recipe(Base):
    __tablename__ = "recipes"
    id = Column(String(36), primary_key=True, default=new_uuid)
    product_id = Column(String(36), ForeignKey("products.id"), unique=True, nullable=False)
    items_json = Column(JSON, default=list)
    total_cost = Column(Numeric(12, 2), default=0)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class StockMovement(Base):
    __tablename__ = "stock_movements"
    id = Column(String(36), primary_key=True, default=new_uuid)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    ingredient_id = Column(String(36), ForeignKey("ingredients.id"), nullable=False, index=True)
    movement_type = Column(String(40), nullable=False)  # sale_deduction | purchase_in | wastage | adjustment
    quantity_delta = Column(Float, nullable=False)
    previous_stock = Column(Float, nullable=False)
    new_stock = Column(Float, nullable=False)
    unit_cost = Column(Numeric(12, 2), default=0)
    reference_type = Column(String(40), nullable=False)
    reference_id = Column(String(64), nullable=False, index=True)
    idempotency_key = Column(String(120), nullable=True, index=True)
    performed_by = Column(String(120), nullable=False)
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Purchase(Base):
    __tablename__ = "purchases"
    id = Column(String(36), primary_key=True, default=new_uuid)
    order_number = Column(String(60), unique=True, nullable=False)
    supplier_id = Column(String(36), ForeignKey("suppliers.id"), nullable=False)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    items_json = Column(JSON, default=list)
    total = Column(Numeric(12, 2), nullable=False)
    paid_amount = Column(Numeric(12, 2), default=0)
    payment_status = Column(String(20), default="paid")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class RestaurantTable(Base):
    __tablename__ = "tables"
    id = Column(String(36), primary_key=True, default=new_uuid)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    number = Column(String(30), nullable=False)
    capacity = Column(Integer, default=4)
    section = Column(String(80), default="الصالة")
    status = Column(String(30), default="available")
    current_order_id = Column(String(36), nullable=True)


class Customer(Base):
    __tablename__ = "customers"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(150), nullable=False)
    phone = Column(String(40), unique=True, nullable=False, index=True)
    address = Column(String(300))
    area = Column(String(120))
    orders_count = Column(Integer, default=0)
    total_spent = Column(Numeric(12, 2), default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Offer(Base):
    __tablename__ = "offers"
    id = Column(String(36), primary_key=True, default=new_uuid)
    name_ar = Column(String(180), nullable=False)
    name_en = Column(String(180))
    description = Column(Text)
    image_url = Column(Text)
    original_price = Column(Numeric(12, 2), nullable=False)
    offer_price = Column(Numeric(12, 2), nullable=False)
    status = Column(String(20), default="active", index=True)
    sort_order = Column(Integer, default=0)
    start_date = Column(String(20))
    end_date = Column(String(20))
    created_at = Column(DateTime(timezone=True), default=utcnow)


class OfferItem(Base):
    __tablename__ = "offer_items"
    id = Column(String(36), primary_key=True, default=new_uuid)
    offer_id = Column(String(36), ForeignKey("offers.id"), nullable=False, index=True)
    product_id = Column(String(36), ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)


class Order(Base):
    __tablename__ = "orders"
    id = Column(String(36), primary_key=True, default=new_uuid)
    idempotency_key = Column(String(120), unique=True, nullable=False, index=True)
    order_number = Column(String(60), nullable=False, index=True)
    order_type = Column(String(30), nullable=False)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False, index=True)
    cashier_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    table_id = Column(String(36), ForeignKey("tables.id"), nullable=True)
    customer_id = Column(String(36), ForeignKey("customers.id"), nullable=True)
    subtotal = Column(Numeric(12, 2), nullable=False)
    discount_amount = Column(Numeric(12, 2), default=0)
    delivery_fee = Column(Numeric(12, 2), default=0)
    total = Column(Numeric(12, 2), nullable=False)
    paid_amount = Column(Numeric(12, 2), default=0)
    status = Column(String(30), default="confirmed", index=True)
    payment_status = Column(String(30), default="paid")
    print_status = Column(String(30), default="pending")
    source_device_id = Column(String(120), nullable=True)
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    synced_at = Column(DateTime(timezone=True), default=utcnow)


class OrderItem(Base):
    __tablename__ = "order_items"
    id = Column(String(36), primary_key=True, default=new_uuid)
    order_id = Column(String(36), ForeignKey("orders.id"), nullable=False, index=True)
    product_id = Column(String(36), ForeignKey("products.id"), nullable=True)
    offer_id = Column(String(36), ForeignKey("offers.id"), nullable=True)
    product_name_ar = Column(String(180), nullable=False)
    unit_price = Column(Numeric(12, 2), nullable=False)
    cost_price = Column(Numeric(12, 2), default=0)
    quantity = Column(Float, nullable=False)
    item_total = Column(Numeric(12, 2), nullable=False)
    notes = Column(Text)


class OrderStatusHistory(Base):
    __tablename__ = "order_status_history"
    id = Column(String(36), primary_key=True, default=new_uuid)
    order_id = Column(String(36), ForeignKey("orders.id"), nullable=False, index=True)
    previous_status = Column(String(30), nullable=True)
    new_status = Column(String(30), nullable=False)
    changed_by_user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    reason = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Payment(Base):
    __tablename__ = "payments"
    id = Column(String(36), primary_key=True, default=new_uuid)
    order_id = Column(String(36), ForeignKey("orders.id"), nullable=False, index=True)
    method = Column(String(40), nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    reference = Column(String(120))
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Expense(Base):
    __tablename__ = "expenses"
    id = Column(String(36), primary_key=True, default=new_uuid)
    idempotency_key = Column(String(120), unique=True, nullable=True)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    title = Column(String(180), nullable=False)
    category = Column(String(80), nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    paid_from_drawer = Column(Boolean, default=True)
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)


class CashSession(Base):
    __tablename__ = "cash_sessions"
    id = Column(String(36), primary_key=True, default=new_uuid)
    shift_number = Column(String(40), nullable=False)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    start_time = Column(DateTime(timezone=True), default=utcnow)
    end_time = Column(DateTime(timezone=True), nullable=True)
    starting_cash = Column(Numeric(12, 2), default=0)
    cash_sales = Column(Numeric(12, 2), default=0)
    card_sales = Column(Numeric(12, 2), default=0)
    expenses = Column(Numeric(12, 2), default=0)
    expected_cash = Column(Numeric(12, 2), default=0)
    actual_cash = Column(Numeric(12, 2), nullable=True)
    status = Column(String(20), default="open")


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(String(36), primary_key=True, default=new_uuid)
    type = Column(String(50), nullable=False, index=True)
    severity = Column(String(20), default="info")
    title_ar = Column(String(200), nullable=False)
    title_en = Column(String(200), nullable=False)
    message_ar = Column(Text, nullable=False)
    message_en = Column(Text, nullable=False)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=True)
    reference_id = Column(String(64), nullable=True)
    read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)


class PrinterJob(Base):
    __tablename__ = "printer_jobs"
    id = Column(String(36), primary_key=True, default=new_uuid)
    order_id = Column(String(36), ForeignKey("orders.id"), nullable=False, index=True)
    target = Column(String(40), default="kitchen_80mm")
    printer_name = Column(String(150), nullable=False)
    status = Column(String(30), default="pending")
    copies = Column(Integer, default=1)
    is_reprint = Column(Boolean, default=False)
    error_message = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class PrinterLog(Base):
    __tablename__ = "printer_logs"
    id = Column(String(36), primary_key=True, default=new_uuid)
    job_id = Column(String(36), ForeignKey("printer_jobs.id"), nullable=False, index=True)
    event = Column(String(40), nullable=False)
    details = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class SyncLog(Base):
    __tablename__ = "sync_logs"
    id = Column(String(36), primary_key=True, default=new_uuid)
    operation_id = Column(String(120), nullable=False, index=True)
    idempotency_key = Column(String(120), nullable=False, index=True)
    device_id = Column(String(120), nullable=False)
    entity = Column(String(60), nullable=False)
    entity_id = Column(String(64), nullable=False)
    action = Column(String(20), nullable=False)
    status = Column(String(40), nullable=False)
    message = Column(Text)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    user_name = Column(String(150), nullable=False)
    role_code = Column(String(50), nullable=False)
    action = Column(String(200), nullable=False)
    category = Column(String(40), nullable=False)
    details = Column(Text)
    ip_address = Column(String(64))
    timestamp = Column(DateTime(timezone=True), default=utcnow, index=True)
