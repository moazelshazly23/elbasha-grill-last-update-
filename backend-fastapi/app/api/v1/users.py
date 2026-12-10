import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.security import ROLE_PERMISSIONS, hash_password, require_permission
from app.db.session import get_db
from app.models.all_models import AuditLog, User

router = APIRouter(prefix="/users", tags=["Users & RBAC"])


class UpsertUserBody(BaseModel):
    id: Optional[str] = None
    name: str
    username: str
    email: Optional[str] = None
    phone: Optional[str] = None
    role: str = "cashier"
    branchId: str = "branch-1"
    password: Optional[str] = None
    pin: Optional[str] = None
    permissions: Optional[List[str]] = None
    active: bool = True


@router.get("")
def list_users(_auth: dict = Depends(require_permission("users:manage")), db: Session = Depends(get_db)):
    users = db.query(User).all()
    return {
        "success": True,
        "data": [
            {
                "id": u.id,
                "name": u.name,
                "username": u.username,
                "email": u.email,
                "phone": u.phone,
                "role": u.role_code,
                "branchId": u.branch_id,
                "permissions": u.permissions or ROLE_PERMISSIONS.get(u.role_code, []),
                "active": u.active,
            }
            for u in users
        ],
    }


@router.post("", status_code=201)
def upsert_user(
    body: UpsertUserBody,
    auth: dict = Depends(require_permission("users:manage")),
    db: Session = Depends(get_db),
):
    if auth.get("role") not in ("super_admin", "owner", "admin"):
        raise HTTPException(status_code=403, detail="Only Owner/Admin/SuperAdmin can manage users")
    valid_role = body.role if body.role in ROLE_PERMISSIONS else "cashier"
    perms = body.permissions if body.permissions is not None else ROLE_PERMISSIONS[valid_role]

    user = db.query(User).filter(User.username == body.username.strip()).first()
    if user:
        user.name = body.name
        user.email = body.email
        user.phone = body.phone
        user.role_code = valid_role
        user.branch_id = body.branchId
        user.permissions = perms
        user.active = body.active
        if body.password:
            user.password_hash = hash_password(body.password)
        if body.pin:
            user.pin_hash = hash_password(body.pin)
    else:
        user = User(
            id=body.id or f"usr-{uuid.uuid4()}",
            name=body.name,
            username=body.username.strip(),
            email=body.email,
            phone=body.phone,
            role_code=valid_role,
            branch_id=body.branchId,
            password_hash=hash_password(body.password or "123456"),
            pin_hash=hash_password(body.pin) if body.pin else None,
            permissions=perms,
            active=body.active,
        )
        db.add(user)

    db.add(
        AuditLog(
            id=f"aud-{uuid.uuid4()}",
            user_id=auth["sub"],
            user_name=auth.get("name", "Admin"),
            role_code=auth.get("role", "admin"),
            action=f"Upsert user {user.username} ({valid_role})",
            category="auth",
        )
    )
    db.commit()
    return {
        "success": True,
        "data": {
            "id": user.id,
            "name": user.name,
            "username": user.username,
            "role": user.role_code,
            "active": user.active,
        },
    }
