import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { ADMIN_EMAILS, FIREBASE_PROJECT_ID, GUEST_CONFIG } from '../config/env.ts';
import { isSubscriptionActive, serverStore } from '../services/store.ts';
import { syncUserEntitlementFromStripe } from '../services/stripe.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function getFirebaseAdminAuth() {
  if (!FIREBASE_PROJECT_ID) {
    return null;
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId: FIREBASE_PROJECT_ID,
      });
  return getAuth(app);
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'Please sign in to continue.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'Missing authentication token.',
    });
    return;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(503).json({
      code: 'FIREBASE_NOT_CONFIGURED',
      message: 'Firebase project ID is not configured on the server.',
    });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    const isAdmin = Boolean(email && emailVerified && ADMIN_EMAILS.includes(email));

    req.user = {
      uid: decoded.uid,
      email,
      emailVerified,
      name: decoded.name || email.split('@')[0] || 'User',
      isAdmin,
    };
    next();
  } catch {
    res.status(401).json({
      code: 'INVALID_TOKEN',
      message: 'Your session has expired or is invalid. Please sign in again.',
    });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Authentication required.' });
    return;
  }
  if (!req.user.isAdmin) {
    res.status(403).json({
      code: 'FORBIDDEN',
      message: 'Administrator access with a verified email is required.',
    });
    return;
  }
  next();
}

export async function requireSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ code: 'AUTH_REQUIRED', message: 'Authentication required.' });
    return;
  }

  let entitlement = serverStore.getEntitlement(req.user.uid);
  if (!isSubscriptionActive(entitlement) && req.user.email) {
    entitlement = await syncUserEntitlementFromStripe(req.user.uid, req.user.email);
  }

  if (!isSubscriptionActive(entitlement)) {
    res.status(402).json({
      code: 'SUBSCRIPTION_REQUIRED',
      message: 'An active CARL GPT Monthly ($10/mo) or Annual ($30/yr) subscription is required to use this feature.',
    });
    return;
  }

  next();
}

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function verifyCsrfOrigin(req: Request, res: Response, next: NextFunction): void {
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'carl-gpt') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (typeof origin === 'string' && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
  }
  res.status(403).json({
    code: 'CSRF_CHECK_FAILED',
    message: 'Request origin could not be verified.',
  });
}

const rateBuckets = new Map<string, number[]>();
const guestIpRateBuckets = new Map<string, number[]>();

export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.user?.uid || req.ip || 'anonymous';
  const limits = serverStore.getLimits();
  const maxPerMinute = Math.max(5, limits.requestsPerMinute || 30);
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (rateBuckets.get(key) || []).filter((t) => t > windowStart);

  if (timestamps.length >= maxPerMinute) {
    res.status(429).json({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a moment before trying again.',
    });
    return;
  }

  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  next();
}

export function guestRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'anonymous';
  const maxPerMinute = GUEST_CONFIG.requestsPerMinutePerIp;
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (guestIpRateBuckets.get(key) || []).filter((t) => t > windowStart);

  if (timestamps.length >= maxPerMinute) {
    res.status(429).json({
      code: 'RATE_LIMITED',
      message: 'Too many guest messages at once. Please wait a moment.',
    });
    return;
  }

  timestamps.push(now);
  guestIpRateBuckets.set(key, timestamps);
  next();
}

export function enforceMonthlyQuota(
  userId: string,
  kind: 'request' | 'image' | 'audio' | 'file',
): { allowed: boolean; message?: string } {
  const limits = serverStore.getLimits();
  const usage = serverStore.getUsage(userId);

  if (kind === 'request') {
    if (usage.aiRequests >= limits.monthlyRequests) {
      return { allowed: false, message: 'Monthly AI request limit reached.' };
    }
    if (usage.textTokens >= limits.monthlyTokens) {
      return { allowed: false, message: 'Monthly token usage limit reached.' };
    }
  }
  if (kind === 'image' && usage.generatedImages >= limits.monthlyImages) {
    return { allowed: false, message: 'Monthly image generation limit reached.' };
  }
  if (kind === 'audio' && usage.audioSeconds >= limits.monthlyAudioSeconds) {
    return { allowed: false, message: 'Monthly voice/audio usage limit reached.' };
  }
  if (kind === 'file' && usage.filesProcessed >= limits.monthlyFiles) {
    return { allowed: false, message: 'Monthly document processing limit reached.' };
  }

  return { allowed: true };
}
