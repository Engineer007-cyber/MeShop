import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set (>= 32 chars) in production');
}

export const env = {
  isProd,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGO_URI || '',
  redisUrl: process.env.REDIS_URL || '',

  // No trailing slash: links in emails and payment redirects are built from it.
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').trim().replace(/\/+$/, ''),
  serverUrl: process.env.SERVER_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${num(process.env.PORT, 5000)}`,

  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me-please-0123456789',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Math.max(10, num(process.env.BCRYPT_ROUNDS, 12)),

  // Number of reverse proxies in front of the API, used to find the visitor's real IP.
  trustProxy: num(process.env.TRUST_PROXY || undefined, 1),
  rateLimitMax: num(process.env.RATE_LIMIT_MAX, 100),
  rateLimitWindowMs: num(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),

  currency: (process.env.CURRENCY || 'XAF').toUpperCase(),
  taxRate: num(process.env.TAX_RATE, 0.1925),
  freeShippingThreshold: num(process.env.FREE_SHIPPING_THRESHOLD, 30000),
  standardShipping: num(process.env.STANDARD_SHIPPING_PRICE, 3000),
  expressShipping: num(process.env.EXPRESS_SHIPPING_PRICE, 8500),
  lowStockThreshold: num(process.env.LOW_STOCK_THRESHOLD, 5),

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  // Simulated payment gateway for local development when no real keys are configured.
  mockPayments: !isProd && process.env.MOCK_PAYMENTS !== 'false',

  // Demo data: password of the admin account (required in production), and
  // automatic seeding of an empty production database.
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || '',
  seedDemo: process.env.SEED_DEMO === 'true',

  googleClientId: process.env.GOOGLE_CLIENT_ID || '',

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  mail: {
    host: process.env.SMTP_HOST || '',
    port: num(process.env.SMTP_PORT, 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'MeShop <no-reply@meshop.local>',
  },

  paths: {
    root: path.resolve(__dirname, '../..'),
    uploads: path.resolve(__dirname, '../../storage/uploads'),
    invoices: path.resolve(__dirname, '../../storage/invoices'),
    devDb: path.resolve(__dirname, '../../storage/devdb'),
    legacyImages: path.resolve(__dirname, '../../../src/image'),
  },
};
