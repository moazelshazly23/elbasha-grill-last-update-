import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { SystemRole } from './types';

const JWT_SECRET =
  process.env.JWT_SECRET ||
  process.env.POS_DEVICE_TOKEN ||
  'el-basha-grill-jwt-dev-signing-secret-change-in-production';

const ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 4; // 4 hours
const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface JwtPayload {
  sub: string;
  username: string;
  name: string;
  role: SystemRole;
  branchId: string;
  permissions: string[];
  type: 'access';
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: JwtPayload;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, storedHash?: string): boolean {
  if (!plain || !storedHash) return false;
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actualBuf = crypto.scryptSync(plain, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  }
  return false;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAccessToken(user: {
  id: string;
  username: string;
  name: string;
  role: SystemRole;
  branchId: string;
  permissions: string[];
}): { accessToken: string; expiresIn: number } {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: JwtPayload = {
    sub: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    branchId: user.branchId,
    permissions: user.permissions,
    type: 'access',
    iat: now,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${encodedHeader}.${encodedPayload}`).digest()
  );

  return {
    accessToken: `${encodedHeader}.${encodedPayload}.${signature}`,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export function verifyAccessToken(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [encodedHeader, encodedPayload, signature] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', JWT_SECRET).update(`${encodedHeader}.${encodedPayload}`).digest()
    );
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as JwtPayload;
    if (payload.type !== 'access' || !payload.sub || !payload.exp) return null;
    if (Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createRefreshToken(): { rawToken: string; tokenHash: string; expiresAt: string } {
  const rawToken = `ebr_${crypto.randomBytes(40).toString('hex')}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();
  return { rawToken, tokenHash, expiresAt };
}

export const ROLE_PERMISSIONS: Record<SystemRole, string[]> = {
  super_admin: ['*'],
  owner: [
    'owner:dashboard',
    'owner:reports',
    'owner:orders',
    'owner:inventory',
    'owner:employees',
    'owner:expenses',
    'owner:notifications',
    'owner:devices',
    'users:manage',
    'orders:create',
    'orders:cancel',
    'orders:refund',
    'orders:read',
    'catalog:write',
    'inventory:write',
    'inventory:adjust',
    'offers:write',
    'expenses:write',
    'shifts:manage',
    'sync:push',
    'sync:pull',
    'printers:manage',
    'audit:read',
    'backup:export',
  ],
  admin: [
    'owner:dashboard',
    'owner:reports',
    'owner:orders',
    'owner:inventory',
    'owner:employees',
    'owner:expenses',
    'owner:notifications',
    'owner:devices',
    'users:manage',
    'orders:create',
    'orders:cancel',
    'orders:refund',
    'orders:read',
    'catalog:write',
    'inventory:write',
    'inventory:adjust',
    'offers:write',
    'expenses:write',
    'shifts:manage',
    'sync:push',
    'sync:pull',
    'printers:manage',
    'audit:read',
    'backup:export',
  ],
  manager: [
    'owner:dashboard',
    'owner:reports',
    'owner:orders',
    'owner:inventory',
    'owner:expenses',
    'orders:create',
    'orders:cancel',
    'orders:refund',
    'orders:read',
    'catalog:write',
    'inventory:write',
    'inventory:adjust',
    'offers:write',
    'expenses:write',
    'shifts:manage',
    'sync:push',
    'sync:pull',
    'printers:manage',
  ],
  cashier: [
    'orders:create',
    'orders:read',
    'shifts:manage',
    'expenses:write',
    'sync:push',
    'sync:pull',
    'printers:manage',
  ],
  kitchen: ['orders:read', 'orders:kitchen_status', 'printers:manage'],
};

export function hasPermission(userRole: SystemRole, userPerms: string[], required: string): boolean {
  if (userRole === 'super_admin' || userPerms.includes('*') || userPerms.includes('all')) {
    return true;
  }
  const roleDefaults = ROLE_PERMISSIONS[userRole] || [];
  return roleDefaults.includes(required) || userPerms.includes(required);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication token is required' },
    });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    return res.status(401).json({
      success: false,
      error: { code: 'TOKEN_INVALID_OR_EXPIRED', message: 'Session expired or invalid token' },
    });
  }
  req.auth = payload;
  next();
}

export function requireRoles(...roles: SystemRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      });
    }
    if (req.auth.role === 'super_admin' || roles.includes(req.auth.role)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: `Role '${req.auth.role}' is not permitted to perform this action`,
      },
    });
  };
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      });
    }
    if (hasPermission(req.auth.role, req.auth.permissions || [], permission)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      error: {
        code: 'FORBIDDEN_PERMISSION',
        message: `Missing required permission: ${permission}`,
      },
    });
  };
}

// Simple sliding-window rate limiter per IP + route prefix
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.baseUrl}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      return res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' },
      });
    }
    next();
  };
}
