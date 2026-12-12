import { verifySessionJwt } from '../utils/crypto.js';

export function createAuthMiddleware({ authService, config }) {
  async function authenticate(req, _res, next) {
    try {
      const cookieToken = req.cookies?.[config.cookieName];
      if (cookieToken) {
        try {
          const payload = verifySessionJwt(cookieToken, config.jwtSecret);
          const user = await authService.getUserById(Number(payload.sub));
          if (user) {
            req.auth = { user, authType: 'session' };
            return next();
          }
        } catch {
          // Invalid or expired session cookie falls through to unauthenticated or API key check
        }
      }

      const bearer = req.headers.authorization;
      const xApiKey = req.headers['x-api-key'];
      let rawKey = null;

      if (typeof bearer === 'string' && bearer.toLowerCase().startsWith('bearer ')) {
        rawKey = bearer.slice(7).trim();
      } else if (typeof xApiKey === 'string' && xApiKey.trim()) {
        rawKey = xApiKey.trim();
      }

      if (rawKey) {
        const result = await authService.authenticateApiToken(rawKey);
        if (result) {
          req.auth = { user: result.user, authType: 'api_key', tokenId: result.tokenId };
          return next();
        }
      }

      req.auth = null;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function requireAuth(req, res, next) {
    if (!req.auth?.user) {
      return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    }
    return next();
  }

  function requireSessionAuth(req, res, next) {
    if (!req.auth?.user) {
      return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    }
    if (req.auth.authType !== 'session') {
      return res.status(403).json({
        error: 'This action requires a browser session',
        code: 'SESSION_REQUIRED',
      });
    }
    return next();
  }

  return { authenticate, requireAuth, requireSessionAuth };
}
