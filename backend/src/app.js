import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { csrfGuard, sanitizeBody } from './middleware/security.js';
import { errorHandler, notFound } from './middleware/error.js';
import { webhook } from './controllers/paymentController.js';
import apiRoutes from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy); // behind a load balancer / reverse proxy (NFR-3.2)
  app.disable('x-powered-by');

  // NFR-2.2: security headers incl. a CSP compatible with Stripe/Razorpay/Google sign-in.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://accounts.google.com', 'https://js.stripe.com'],
          frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://accounts.google.com', 'https://js.stripe.com'],
          connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://accounts.google.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        },
      },
    })
  );
  app.use(cors({ origin: env.clientUrl, credentials: true }));
  app.use(compression());
  if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // FR-4.2: webhooks need the raw body for signature verification (before express.json).
  app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhook);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use(mongoSanitize()); // NoSQL injection: strips $ and . operators from input
  app.use(sanitizeBody); // XSS: strips HTML from body strings
  app.use(csrfGuard);

  // NFR-2.3: max RATE_LIMIT_MAX requests per window per IP on the API.
  app.use(
    '/api',
    rateLimit({
      windowMs: env.rateLimitWindowMs,
      limit: env.rateLimitMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { message: 'Trop de requêtes, veuillez réessayer dans quelques minutes.' },
    })
  );

  app.use('/uploads', express.static(env.paths.uploads, { maxAge: '30d', immutable: true }));
  // Personal data (cart, orders, account) must never be stored by a CDN placed in front of the API.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-cache');
    next();
  });
  app.use('/api', apiRoutes);
  app.use('/api', notFound);

  // Production single-container mode: serve the built React SPA.
  const clientDist = path.resolve(env.paths.root, '../frontend/dist');
  if (env.isProd && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '7d', index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
