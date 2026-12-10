import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import { Response } from 'express';
import { verifyAccessToken } from './security';

export interface RealtimeEvent {
  type:
    | 'connected'
    | 'order:created'
    | 'order:updated'
    | 'order:cancelled'
    | 'order:refunded'
    | 'inventory:updated'
    | 'inventory:low_stock'
    | 'sync:pushed'
    | 'device:status'
    | 'printer:log'
    | 'notification:created'
    | 'shift:updated';
  payload: any;
  timestamp: string;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private wsClients: Set<WebSocket> = new Set();
  private sseClients: Set<Response> = new Set();

  public attach(server: http.Server): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws/v1/stream') {
        return; // Allow Vite or other handlers to process non-v1 upgrades
      }

      const token = url.searchParams.get('token');
      if (token && !verifyAccessToken(token)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss!.handleUpgrade(req, socket, head, (ws) => {
        this.wss!.emit('connection', ws, req);
      });
    });

    this.wss.on('connection', (ws) => {
      this.wsClients.add(ws);
      ws.send(
        JSON.stringify({
          type: 'connected',
          payload: { channel: 'el-basha-v1-stream' },
          timestamp: new Date().toISOString(),
        })
      );

      ws.on('close', () => {
        this.wsClients.delete(ws);
      });
      ws.on('error', () => {
        this.wsClients.delete(ws);
      });
    });
  }

  public addSseClient(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    this.sseClients.add(res);
    res.write(
      `data: ${JSON.stringify({
        type: 'connected',
        payload: { channel: 'el-basha-v1-sse' },
        timestamp: new Date().toISOString(),
      })}\n\n`
    );

    res.on('close', () => {
      this.sseClients.delete(res);
    });
  }

  public broadcast(type: RealtimeEvent['type'], payload: any): void {
    const event: RealtimeEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    const serialized = JSON.stringify(event);

    for (const ws of this.wsClients) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(serialized);
        } catch {
          this.wsClients.delete(ws);
        }
      }
    }

    for (const res of this.sseClients) {
      try {
        res.write(`data: ${serialized}\n\n`);
      } catch {
        this.sseClients.delete(res);
      }
    }
  }

  public getStats() {
    return {
      wsClients: this.wsClients.size,
      sseClients: this.sseClients.size,
    };
  }
}

export const realtimeHub = new RealtimeHub();
