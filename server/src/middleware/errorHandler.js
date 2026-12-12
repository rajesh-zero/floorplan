import { AppError } from '../utils/planValidation.js';

export function createErrorHandler({ isProduction }) {
  return function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request body', code: 'BAD_JSON' });
    }

    const status = Number(err?.status || 500);
    const message =
      status >= 500 && isProduction ? 'Internal server error' : err?.message || 'Internal server error';

    if (status >= 500) {
      console.error('[server error]', err);
    }

    return res.status(status).json({ error: message, code: err?.code || 'SERVER_ERROR' });
  };
}
