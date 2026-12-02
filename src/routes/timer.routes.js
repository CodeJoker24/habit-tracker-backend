import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { safeRecompute } from '../services/gamification.service.js';
import {
  createSession,
  deleteAllSessions,
  deleteSession,
  listSessions,
} from '../services/timer.service.js';
import { wantsPagination } from '../services/supabaseData.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { timerSessionSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive, createUserRateLimiter(), idempotency);

router.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const result = await listSessions(req.auth.token, req.auth.user.id, req.query);
    if (result.nextCursor) res.set('X-Next-Cursor', result.nextCursor);
    res.json({
      success: true,
      data: wantsPagination(req.query) ? result : result.items,
      ...(wantsPagination(req.query) ? {} : { nextCursor: result.nextCursor }),
    });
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
