import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const allowedOrigins = () => new Set([env.clientUrl, env.serverUrl].map((u) => new URL(u).origin));

/**
 * CSRF mitigation (NFR-2.2): the auth cookie is SameSite=Lax, and every
 * state-changing request must come from an allowed Origin/Referer.
 * Payment webhooks are exempt (they are verified by signature instead).
 */
export function csrfGuard(req, _res, next) {
  if (SAFE_METHODS.has(req.method) || req.path.startsWith('/api/payments/webhook')) return next();
  const source = req.get('origin') || req.get('referer');
  if (!source) {
    // Non-browser clients (curl, server-to-server) don't send Origin and can't carry a victim's cookies.
    return req.cookies && Object.keys(req.cookies).length ? next(ApiError.forbidden('Origine manquante')) : next();
  }
  let origin;
  try {
    origin = new URL(source).origin;
  } catch {
    return next(ApiError.forbidden('Origine invalide'));
  }
  if (!allowedOrigins().has(origin)) return next(ApiError.forbidden('Origine non autorisée'));
  next();
}

const TAG_RE = /<\/?[a-z][^>]*>/gi;
const SCRIPTISH_RE = /(javascript:|on\w+\s*=)/gi;

function clean(value) {
  if (typeof value === 'string') return value.replace(TAG_RE, '').replace(SCRIPTISH_RE, '');
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = clean(value[key]);
  }
  return value;
}

/** XSS input sanitization: strips HTML tags / inline handlers from body strings. */
export function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) clean(req.body);
  next();
}
