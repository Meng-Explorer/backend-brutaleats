import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { logger } from './middleware/logger.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';
import restaurantRoutes from './routes/restaurantRoutes.js';
import menuItemRoutes from './routes/menuItemRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import driverRoutes from './routes/driverRoutes.js';
import couponRoutes from './routes/couponRoutes.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';

const app = express();
const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
const mongoUri = process.env.MONGODB_URI;
const jwtSecret = process.env.JWT_SECRET;
const mongoSelectionTimeout = Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || 10000);
const corsOrigins = (process.env.CORS_ORIGINS ?? (production ? '' : 'http://localhost:5173,http://localhost:4173'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}
if (!mongoUri) throw new Error('MONGODB_URI is required');
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters');
}
if (!Number.isInteger(mongoSelectionTimeout) || mongoSelectionTimeout < 1000) {
  throw new Error('MONGODB_SERVER_SELECTION_TIMEOUT_MS must be an integer of at least 1000');
}
if (production && corsOrigins.length === 0) {
  throw new Error('Production requires at least one CORS_ORIGINS entry');
}
if (process.env.TRUST_PROXY !== undefined && !/^\d+$/.test(process.env.TRUST_PROXY)) {
  throw new Error('TRUST_PROXY must be a non-negative integer hop count');
}

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    // Requests without Origin include server-to-server calls and health probes.
    if (!origin || corsOrigins.includes(origin)) return callback(null, true);
    return callback(new AppError('Origin is not allowed', 403));
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use(logger);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: production ? 300 : 1200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health/live' || req.path === '/health/ready',
  message: { success: false, error: 'Too many requests. Try again later' },
});
app.use('/api', apiLimiter);

app.get('/api/health/live', (_req, res) => {
  res.json({ success: true, data: { status: 'live' } });
});
app.get('/api/health/ready', (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    success: ready,
    data: { status: ready ? 'ready' : 'database-unavailable' },
  });
});
// Kept for existing clients; readiness includes MongoDB connectivity.
app.get('/api/health', (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    success: ready,
    data: ready ? 'API is running' : 'Database is unavailable',
  });
});

app.use('/api/restaurants', restaurantRoutes);
app.use('/api/menu-items', menuItemRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

app.use(notFound);
app.use(errorHandler);

let server;
try {
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: mongoSelectionTimeout,
  });

  server = app.listen(port, '0.0.0.0');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  console.log(`API listening on port ${port}`);
} catch (error) {
  console.error('API startup failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
}

let isShuttingDown = false;
const shutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received; closing API`);

  const forceExit = setTimeout(() => process.exit(1), 10000);
  forceExit.unref();
  server.close(async (error) => {
    try {
      await mongoose.disconnect();
      clearTimeout(forceExit);
      if (error) {
        console.error('API shutdown failed:', error.message);
        process.exitCode = 1;
      }
    } catch (disconnectError) {
      console.error('MongoDB shutdown failed:', disconnectError.message);
      process.exitCode = 1;
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
