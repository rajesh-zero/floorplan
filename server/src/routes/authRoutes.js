import { Router } from 'express';

function setSessionCookie(res, token, config) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res, config) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.cookieSecure,
  });
}

export function createAuthRouter({ authService, authMiddleware, authStrictLimiter, config }) {
  const router = Router();

  router.get('/config', (_req, res) => {
    res.json({ allowRegistration: config.allowRegistration });
  });

  router.get('/me', authMiddleware.requireAuth, (req, res) => {
    res.json({ user: req.auth.user, authType: req.auth.authType });
  });

  router.post('/register', authStrictLimiter, async (req, res, next) => {
    try {
      const { user, sessionToken } = await authService.register(req.body || {});
      setSessionCookie(res, sessionToken, config);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authStrictLimiter, async (req, res, next) => {
    try {
      const { user, sessionToken } = await authService.login(req.body || {});
      setSessionCookie(res, sessionToken, config);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, config);
    res.json({ ok: true });
  });

  router.post('/password', authMiddleware.requireSessionAuth, async (req, res, next) => {
    try {
      await authService.changePassword(req.auth.user.id, req.body || {});
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/tokens', authMiddleware.requireSessionAuth, async (req, res, next) => {
    try {
      const tokens = await authService.listApiTokens(req.auth.user.id);
      res.json({ tokens });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tokens', authMiddleware.requireSessionAuth, async (req, res, next) => {
    try {
      const result = await authService.createApiToken(req.auth.user.id, req.body?.name);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/tokens/:id', authMiddleware.requireSessionAuth, async (req, res, next) => {
    try {
      await authService.revokeApiToken(req.auth.user.id, Number(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
