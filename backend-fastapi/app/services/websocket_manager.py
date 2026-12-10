import json
from typing import Dict, List
from fastapi import WebSocket


class WebSocketConnectionManager:
    """Broadcasts live restaurant events to Web Owner Dashboard & Android clients."""

    def __init__(self) -> None:
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, event: str, data: dict) -> None:
        payload = json.dumps({"event": event, "data": data}, default=str)
        dead: List[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    def stats(self) -> Dict[str, int]:
        return {"wsClients": len(self.active_connections)}


ws_manager = WebSocketConnectionManager()
