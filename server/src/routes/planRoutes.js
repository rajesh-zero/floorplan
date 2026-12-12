import { Router } from 'express';

export function createPlanRouter({ planService, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const plans = await planService.listPlans(req.auth.user.id);
      res.json({ plans });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const plan = await planService.createPlan(req.auth.user.id, req.body);
      res.status(201).json({ plan });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const plan = await planService.getPlan(Number(req.params.id), req.auth.user.id);
      res.json({ plan });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const plan = await planService.updatePlan(Number(req.params.id), req.auth.user.id, req.body);
      res.json({ plan });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/duplicate', async (req, res, next) => {
    try {
      const plan = await planService.duplicatePlan(Number(req.params.id), req.auth.user.id);
      res.status(201).json({ plan });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      await planService.deletePlan(Number(req.params.id), req.auth.user.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/export.csv', async (req, res, next) => {
    try {
      const { filename, csv } = await planService.exportPlanCsv(Number(req.params.id), req.auth.user.id);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
