from datetime import datetime, timezone
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1 import auth, owner, pos, sync, users
from app.core.config import settings
from app.services.websocket_manager import ws_manager

app = FastAPI(
    title="EL BASHA GRILL – Central Cloud Backend",
    version="1.0.0",
    description="Production REST API v1 + Sync Engine + Owner Command Center + WebSocket Stream",
    docs_url="/api/v1/docs",
    openapi_url="/api/v1/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",")] if settings.CORS_ORIGINS else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_V1_PREFIX = "/api/v1"
app.include_router(auth.router, prefix=API_V1_PREFIX)
app.include_router(owner.router, prefix=API_V1_PREFIX)
app.include_router(pos.router, prefix=API_V1_PREFIX)
app.include_router(sync.router, prefix=API_V1_PREFIX)
app.include_router(users.router, prefix=API_V1_PREFIX)


@app.get(f"{API_V1_PREFIX}/health", tags=["Health"])
def health_check():
    return {
        "success": True,
        "data": {
            "status": "healthy",
            "service": "EL BASHA GRILL FastAPI v1",
            "realtime": ws_manager.stats(),
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.websocket("/ws/v1/stream")
async def websocket_stream(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text('{"event":"pong"}')
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
