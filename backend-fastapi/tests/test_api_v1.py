"""Integration test blueprint for EL BASHA GRILL FastAPI v1 & Idempotent Sync Engine."""
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.db.session import Base, get_db
from app.main import app
from app.models.all_models import Branch, Ingredient, Inventory, Product, Recipe, User
from app.core.security import ROLE_PERMISSIONS, hash_password


def build_test_client():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSession()
    db.add(Branch(id="branch-1", name="الفرع الرئيسي", name_en="Main Branch", is_main=True))
    db.add(User(
        id="usr-owner",
        name="Owner",
        username="owner",
        role_code="owner",
        branch_id="branch-1",
        password_hash=hash_password("owner123"),
        permissions=ROLE_PERMISSIONS["owner"],
    ))
    db.add(User(
        id="usr-cashier",
        name="Cashier",
        username="cashier",
        role_code="cashier",
        branch_id="branch-1",
        password_hash=hash_password("cashier123"),
        permissions=ROLE_PERMISSIONS["cashier"],
    ))
    db.add(Ingredient(id="ing-meat", name="لحم مفروم", unit="kg", min_stock=5, cost_per_unit=300))
    db.add(Inventory(id="inv-1", branch_id="branch-1", ingredient_id="ing-meat", current_stock=20.0))
    db.add(Product(id="prod-kofta", category_id="cat-1", sku="KFT-1", name_ar="كفتة مشوية", name_en="Kofta", price=250, cost_price=120))
    db.add(Recipe(id="rec-1", product_id="prod-kofta", items_json=[{"ingredientId": "ing-meat", "quantity": 0.5}], total_cost=150))
    db.commit()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app), db


def test_rbac_and_idempotent_sync():
    client, db = build_test_client()

    # 1. Cashier login allowed for POS, blocked from Owner dashboard
    c_login = client.post("/api/v1/auth/login", json={"username": "cashier", "password": "cashier123"}).json()
    c_token = c_login["data"]["accessToken"]
    assert client.get("/api/v1/owner/dashboard", headers={"Authorization": f"Bearer {c_token}"}).status_code == 403

    # 2. Push the same offline order TWICE with same idempotencyKey
    idem = f"order-idem-{uuid.uuid4()}"
    payload = {
        "deviceId": "pos-1",
        "operations": [{
            "operationId": "op-1",
            "idempotencyKey": idem,
            "entity": "orders",
            "entityId": "ord-100",
            "action": "create",
            "payload": {
                "orderNumber": "#100",
                "items": [{"productId": "prod-kofta", "productNameAr": "كفتة", "unitPrice": 250, "costPrice": 150, "quantity": 2}],
                "payments": [{"method": "cash", "amount": 500}],
            },
        }],
    }
    r1 = client.post("/api/v1/sync/push", json=payload, headers={"Authorization": f"Bearer {c_token}"}).json()
    r2 = client.post("/api/v1/sync/push", json=payload, headers={"Authorization": f"Bearer {c_token}"}).json()

    assert r1["data"]["results"][0]["status"] == "synced"
    assert r2["data"]["results"][0]["status"] == "duplicate_ignored"

    # Verify inventory deducted ONLY ONCE (20.0 - (2 * 0.5) = 19.0)
    inv = db.query(Inventory).filter(Inventory.ingredient_id == "ing-meat").first()
    assert inv.current_stock == 19.0
