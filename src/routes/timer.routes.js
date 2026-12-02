import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import { validateBody } from '../middleware/validate.js';
import { safeRecompute } from '../services/gamification.service.js';
import {
  createSession,
  deleteAllSessions,
  deleteSession,
  listSessions,
} from '../services/timer.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { timerSessionSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive, idempotency);

router.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const result = await listSessions(req.auth.token, req.auth.user.id);
    if (result.pruned) await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, data: result.sessions });
  }),
);

router.post(
  '/sessions',
  validateBody(timerSessionSchema),
  asyncHandler(async (req, res) => {
    const session = await createSession(req.auth.token, req.body);
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.status(201).json({ success: true, data: session });
  }),
);

router.delete(
  '/sessions',
  asyncHandler(async (req, res) => {
    const result = await deleteAllSessions(req.auth.token, req.auth.user.id);
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, data: result });
  }),
);

router.delete(
  '/sessions/:id',
  asyncHandler(async (req, res) => {
    const result = await deleteSession(req.auth.token, req.auth.user.id, req.params.id);
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, data: result });
  }),
);

export default router;
