import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Callable, List
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)

ROLE_PERMISSIONS = {
    "super_admin": ["*"],
    "owner": [
        "owner:dashboard", "owner:reports", "owner:orders", "owner:inventory",
        "owner:employees", "owner:expenses", "owner:notifications", "owner:devices",
        "users:manage", "orders:create", "orders:cancel", "orders:refund", "orders:read",
        "catalog:write", "inventory:write", "inventory:adjust", "offers:write",
        "expenses:write", "shifts:manage", "sync:push", "sync:pull", "printers:manage",
        "audit:read",
    ],
    "admin": [
        "owner:dashboard", "owner:reports", "owner:orders", "owner:inventory",
        "owner:employees", "owner:expenses", "owner:notifications", "owner:devices",
        "users:manage", "orders:create", "orders:cancel", "orders:refund", "orders:read",
        "catalog:write", "inventory:write", "inventory:adjust", "offers:write",
        "expenses:write", "shifts:manage", "sync:push", "sync:pull", "printers:manage",
        "audit:read",
    ],
    "manager": [
        "owner:dashboard", "owner:reports", "owner:orders", "owner:inventory",
        "orders:create", "orders:cancel", "orders:refund", "orders:read",
        "catalog:write", "inventory:write", "inventory:adjust", "offers:write",
        "expenses:write", "shifts:manage", "sync:push", "sync:pull",
    ],
    "cashier": ["orders:create", "orders:read", "shifts:manage", "expenses:write", "sync:push", "sync:pull", "printers:manage"],
    "kitchen": ["orders:read", "orders:kitchen_status", "printers:manage"],
}


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token() -> tuple[str, str, datetime]:
    raw = f"ebr_{secrets.token_hex(40)}"
    expires = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    return raw, hash_token(raw), expires


def get_current_user_payload(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    try:
        payload = jwt.decode(
            credentials.credentials, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM]
        )
        if payload.get("type") != "access" or not payload.get("sub"):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        return payload
    except JWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Expired or invalid token") from exc


def require_permission(permission: str) -> Callable:
    def dependency(payload: dict = Depends(get_current_user_payload)) -> dict:
        role = payload.get("role", "cashier")
        perms: List[str] = payload.get("permissions", [])
        role_defaults = ROLE_PERMISSIONS.get(role, [])
        if role == "super_admin" or "*" in perms or permission in perms or permission in role_defaults:
            return payload
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permission required: {permission}",
        )
    return dependency
