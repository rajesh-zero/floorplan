import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createPlanRepository } from './repositories/planRepository.js';
import { createUserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createPlanRouter } from './routes/planRoutes.js';
import { createAuthService } from './services/authService.js';
import { createPlanService } from './services/planService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp({ config, pool, userRepository, planRepository, clientDistPath = DEFAULT_CLIENT_DIST }) {
  const app = express();
  app.set('trust proxy', 1);

  const cspDirectives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    frameAncestors: ["'none'"],
  };

  if (!config.cookieSecure) {
    cspDirectives.upgradeInsecureRequests = null;
  }

  app.use(
    helmet({
      contentSecurityPolicy: { directives: cspDirectives },
      hsts: config.cookieSecure ? undefined : false,
      crossOriginOpenerPolicy: config.cookieSecure ? { policy: 'same-origin' } : false,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  const { apiLimiter, authStrictLimiter } = createRateLimiters();
  const resolvedUserRepo = userRepository || createUserRepository(pool);
  const resolvedPlanRepo = planRepository || createPlanRepository(pool);
  const authService = createAuthService({ userRepository: resolvedUserRepo, config });
  const planService = createPlanService({ planRepository: resolvedPlanRepo });
  const authMiddleware = createAuthMiddleware({ authService, config });

  app.use('/api', apiLimiter);
  app.use('/api', authMiddleware.authenticate);
  app.use('/api', createHealthRouter({ pool }));
  app.use('/api/auth', createAuthRouter({ authService, authMiddleware, authStrictLimiter, config }));
  app.use('/api/plans', createPlanRouter({ planService, authMiddleware }));

  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath, { index: false }));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(createErrorHandler({ isProduction: config.isProduction }));
  return app;
}
