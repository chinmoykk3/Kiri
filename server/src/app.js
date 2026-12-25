import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import storeRoutes from './routes/store.routes.js';
import productRoutes from './routes/product.routes.js';
import vendorRoutes from './routes/vendor.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { checkoutRouter, ordersRouter } from './routes/checkout.routes.js';
import { mockGatewayRouter, webhookRouter } from './routes/payment.routes.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { connectDB } from './config/db.js';
import { asyncHandler } from './utils/asyncHandler.js';

export function createApp() {
  const app = express();
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  app.use(
    cors({
      origin: clientUrl,
      credentials: true,
    })
  );

  // Ensure MongoDB is connected in serverless runtimes (no-op when already connected or unset).
  app.use(
    asyncHandler(async (_req, _res, next) => {
      if (process.env.MONGODB_URI) {
        await connectDB(process.env.MONGODB_URI);
      }
      next();
    })
  );

  // Mount payment webhook with raw body parser BEFORE express.json() so HMAC verifies exact bytes.
  app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRouter);

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/stores', storeRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/vendor', vendorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/checkout', checkoutRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/mock-gateway', mockGatewayRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
