import { Router } from 'express';

export function createHealthRouter({ pool }) {
  const router = Router();

  router.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1 AS ok');
      return res.json({ status: 'ok', database: 'connected' });
    } catch {
      return res.status(503).json({ status: 'degraded', database: 'disconnected' });
    }
  });

  return router;
}
