import crypto from 'node:crypto';
import { z } from 'zod';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { apiLimiter } from './middleware/rate-limit.js';
import { errorHandler } from './middleware/error.js';
import { apiV1Router } from './routes/index.js';
import { logger } from './lib/logger.js';
import bedsRouter from './routes/beds.js';
import waitlistRouter from './routes/waitlist.js';
import housekeepingRouter from './routes/housekeeping.js';
import adminRouter from './routes/admin.js';
import { queueRouter } from './routes/queue.routes.js';

export const app = express();

// Stage 1: Correlation ID & Request Tracing Middleware
app.use((req, res, next) => {
  const reqId = req.headers['x-request-id'] || crypto.randomUUID();
  req.id = reqId;
  req.auditId = z.string().uuid().safeParse(reqId).success ? reqId : crypto.randomUUID();
  res.setHeader('X-Request-Id', reqId);
  next();
});

// Stage 2: Security Headers
app.use(helmet());

// Stage 3: CORS Configuration
app.use(
  cors({
    origin: process.env.WEB_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);

// Stage 4: Rate Limiting
app.use(apiLimiter);

// Stage 5: Body Parsers with payload limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Stage 6: Health & Diagnostics
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'hospital-management-core-api',
    uptime_seconds: Math.floor(process.uptime()),
  });
});

// Stage 7: Person A Inpatient & Bed Management Routes
app.use('/beds', bedsRouter);
app.use('/waitlist', waitlistRouter);
app.use('/housekeeping', housekeepingRouter);
app.use('/admin', adminRouter);

// Stage 8: Mount Core API v1 & OPD Queue Routes
app.use('/api/v1/queues', queueRouter);
app.use('/api/v1', apiV1Router);

// Stage 9: 404 Catch-All Handler
app.use((req, res) => {
  res.status(404).json({
    error: {
      code: 'Not_Found',
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});

// Stage 10: Centralized Error Handler
app.use(errorHandler);
