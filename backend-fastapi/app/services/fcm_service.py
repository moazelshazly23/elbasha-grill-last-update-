import os
from typing import Iterable, Optional
from app.core.config import settings


class FcmNotificationService:
    """Firebase Cloud Messaging dispatcher for Android Owner App push alerts."""

    def __init__(self) -> None:
        self._initialized = False
        self._app = None
        self._init_firebase()

    def _init_firebase(self) -> None:
        cred_path = settings.FIREBASE_CREDENTIALS_PATH
        if not cred_path or not os.path.exists(cred_path):
            return
        try:
            import firebase_admin
            from firebase_admin import credentials

            if not firebase_admin._apps:
                cred = credentials.Certificate(cred_path)
                self._app = firebase_admin.initialize_app(cred)
            else:
                self._app = firebase_admin.get_app()
            self._initialized = True
        except Exception as exc:
            print(f"[FCM] Firebase Admin initialization skipped: {exc}")

    def send_push_to_tokens(
        self,
        tokens: Iterable[str],
        title: str,
        body: str,
        data: Optional[dict] = None,
    ) -> dict:
        token_list = [t for t in tokens if t]
        if not token_list or not self._initialized:
            return {"sent": 0, "skipped": len(token_list), "enabled": self._initialized}
        try:
            from firebase_admin import messaging

            msg = messaging.MulticastMessage(
                notification=messaging.Notification(title=title, body=body),
                data={k: str(v) for k, v in (data or {}).items()},
                tokens=token_list,
                android=messaging.AndroidConfig(priority="high"),
            )
            resp = messaging.send_each_for_multicast(msg)
            return {
                "sent": resp.success_count,
                "failed": resp.failure_count,
                "enabled": True,
            }
        except Exception as exc:
            return {"sent": 0, "error": str(exc), "enabled": self._initialized}


fcm_service = FcmNotificationService()
