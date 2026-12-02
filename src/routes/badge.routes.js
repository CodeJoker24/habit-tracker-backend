import { Router } from 'express';
import { authenticate, requireActive, requireRole } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { safeRecordAudit } from '../services/audit.service.js';
import { awardBadge, createBadge, findUsers, listBadges, updateBadge } from '../services/badge.service.js';
import { emitToUser } from '../sockets/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateBody } from '../middleware/validate.js';
import { awardBadgeSchema, createBadgeSchema, updateBadgeSchema } from '../utils/validation.js';

const router = Router();

const searchLimiter = createUserRateLimiter(undefined, {
  windowMs: 60 * 1000,
  limit: 30,
  keyPrefix: 'badge-search',
});

router.use(authenticate, requireActive, requireRole('admin'), createUserRateLimiter());

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await listBadges(req.auth.token) });
  }),
);

router.get(
  '/users',
  searchLimiter,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await findUsers(req.auth.token, String(req.query.search || '').slice(0, 120)),
    });
  }),
);

router.post(
  '/',
  validateBody(createBadgeSchema),
  asyncHandler(async (req, res) => {
    const badgeId = await createBadge(req.auth.token, req.body);
    await safeRecordAudit(req.auth.token, {
      action: 'badge.create',
      targetType: 'badge',
      targetId: badgeId,
      metadata: { code: req.body.code },
    });
    res.status(201).json({ success: true, data: badgeId });
  }),
);

router.put(
  '/:id',
  validateBody(updateBadgeSchema),
  asyncHandler(async (req, res) => {
    const result = await updateBadge(req.auth.token, req.params.id, req.body);
    await safeRecordAudit(req.auth.token, {
      action: 'badge.update',
      targetType: 'badge',
      targetId: req.params.id,
      metadata: { is_active: req.body.is_active },
    });
    res.json({ success: true, data: result });
  }),
);

router.post(
  '/:id/award',
  validateBody(awardBadgeSchema),
  asyncHandler(async (req, res) => {
    const result = await awardBadge(req.auth.token, req.body.user_id, req.params.id);
    await safeRecordAudit(req.auth.token, {
      action: 'badge.award',
      targetType: 'badge',
      targetId: req.params.id,
      metadata: { userId: req.body.user_id },
    });
    emitToUser(req.body.user_id, 'notification:new', { count: 1, at: new Date().toISOString() });
    emitToUser(req.body.user_id, 'gamification:updated', { at: new Date().toISOString() });
    res.json({ success: true, data: result });
  }),
);

export default router;
