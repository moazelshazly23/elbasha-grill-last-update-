import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.security import (
    ROLE_PERMISSIONS,
    create_access_token,
    create_refresh_token,
    get_current_user_payload,
    hash_token,
    verify_password,
)
from app.db.session import get_db
from app.models.all_models import AuditLog, Device, DeviceSession, User

router = APIRouter(prefix="/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None
    pin: Optional[str] = None
    deviceId: Optional[str] = "desktop-pos"
    deviceName: Optional[str] = "POS Terminal"
    deviceType: Optional[str] = "desktop_pos"


class RefreshRequest(BaseModel):
    refreshToken: str


class LogoutRequest(BaseModel):
    refreshToken: Optional[str] = None


def _sanitize_user(u: User) -> dict:
    return {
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


@router.post("/login")
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = None
    if body.username and body.password:
        candidate = db.query(User).filter(User.username == body.username.strip(), User.active.is_(True)).first()
        if candidate and verify_password(body.password, candidate.password_hash):
            user = candidate
    elif body.pin:
        candidates = db.query(User).filter(User.active.is_(True), User.pin_hash.isnot(None)).all()
        for c in candidates:
            if c.pin_hash and verify_password(body.pin, c.pin_hash):
                user = c
                break
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide username/password or pin")

    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    perms = user.permissions or ROLE_PERMISSIONS.get(user.role_code, [])
    access_token = create_access_token({
        "sub": user.id,
        "username": user.username,
        "name": user.name,
        "role": user.role_code,
        "branchId": user.branch_id,
        "permissions": perms,
    })
    raw_refresh, refresh_hash, refresh_expires = create_refresh_token()
    dev_id = body.deviceId or "desktop-pos"
    now = datetime.now(timezone.utc)

    db.add(
        DeviceSession(
            id=f"sess-{uuid.uuid4()}",
            user_id=user.id,
            device_id=dev_id,
            refresh_token_hash=refresh_hash,
            expires_at=refresh_expires,
            revoked=False,
            ip_address=request.client.host if request.client else None,
            created_at=now,
        )
    )

    device = db.query(Device).filter(Device.device_id == dev_id).first()
    if not device:
        db.add(
            Device(
                id=f"dev-{uuid.uuid4()}",
                device_id=dev_id,
                device_name=body.deviceName or "Terminal",
                device_type=body.deviceType or "desktop_pos",
                branch_id=user.branch_id,
                status="online",
                last_seen_at=now,
            )
        )
    else:
        device.status = "online"
        device.last_seen_at = now

    db.add(
        AuditLog(
            id=f"aud-{uuid.uuid4()}",
            user_id=user.id,
            user_name=user.name,
            role_code=user.role_code,
            action="API v1 Login",
            category="auth",
            details=f"Device {dev_id}",
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()

    return {
        "success": True,
        "data": {
            "accessToken": access_token,
            "refreshToken": raw_refresh,
            "tokenType": "Bearer",
            "user": _sanitize_user(user),
        },
        "timestamp": now.isoformat(),
    }


@router.post("/refresh")
def refresh(body: RefreshRequest, request: Request, db: Session = Depends(get_db)):
    incoming_hash = hash_token(body.refreshToken)
    session = (
        db.query(DeviceSession)
        .filter(DeviceSession.refresh_token_hash == incoming_hash, DeviceSession.revoked.is_(False))
        .first()
    )
    if not session or session.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token invalid or expired")

    user = db.query(User).filter(User.id == session.user_id, User.active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive")

    session.revoked = True
    raw_refresh, refresh_hash, refresh_expires = create_refresh_token()
    db.add(
        DeviceSession(
            id=f"sess-{uuid.uuid4()}",
            user_id=user.id,
            device_id=session.device_id,
            refresh_token_hash=refresh_hash,
            expires_at=refresh_expires,
            revoked=False,
            ip_address=request.client.host if request.client else None,
        )
    )
    access_token = create_access_token({
        "sub": user.id,
        "username": user.username,
        "name": user.name,
        "role": user.role_code,
        "branchId": user.branch_id,
        "permissions": user.permissions or ROLE_PERMISSIONS.get(user.role_code, []),
    })
    db.commit()

    return {
        "success": True,
        "data": {
            "accessToken": access_token,
            "refreshToken": raw_refresh,
            "tokenType": "Bearer",
            "user": _sanitize_user(user),
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/logout")
def logout(
    body: LogoutRequest,
    payload: dict = Depends(get_current_user_payload),
    db: Session = Depends(get_db),
):
    if body.refreshToken:
        incoming_hash = hash_token(body.refreshToken)
        sessions = db.query(DeviceSession).filter(DeviceSession.refresh_token_hash == incoming_hash).all()
    else:
        sessions = db.query(DeviceSession).filter(DeviceSession.user_id == payload["sub"]).all()
    for s in sessions:
        s.revoked = True
    db.commit()
    return {"success": True, "data": {"loggedOut": True}, "timestamp": datetime.now(timezone.utc).isoformat()}


@router.get("/me")
def me(payload: dict = Depends(get_current_user_payload), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == payload["sub"]).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"success": True, "data": _sanitize_user(user), "timestamp": datetime.now(timezone.utc).isoformat()}
