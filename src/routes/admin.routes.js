import { Router } from 'express';
import { createUserClient } from '../config/supabase.js';
import { authenticate, requireActive, requireRole } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { deleteAccount, promoteAccount, searchAccounts } from '../services/admin.service.js';
import { listAudit, pruneStaleData, safeRecordAudit } from '../services/audit.service.js';
import { listAllFeedback, updateFeedbackStatus } from '../services/feedback.service.js';
import { wantsPagination } from '../services/supabaseData.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createError } from '../utils/httpError.js';
import { feedbackStatusSchema, userIdParamsSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive, requireRole('admin'), createUserRateLimiter());

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const { data, error } = await createUserClient(req.auth.token).rpc('admin_summary');

    if (error) throw createError(503, 'Administrator data is unavailable');
    res.json({ success: true, data: data ?? {} });
  }),
);

router.get(
  '/deletion-requests',
  asyncHandler(async (req, res) => {
    const { data, error } = await createUserClient(req.auth.token)
      .from('profiles')
      .select('id, email, full_name, role, account_deletion_requested_at')
      .not('account_deletion_requested_at', 'is', null)
      .order('account_deletion_requested_at', { ascending: true });

    if (error) throw createError(503, 'Could not load deletion requests');
    res.json({ success: true, data: data ?? [] });
  }),
);

router.get(
  '/feedback',
  asyncHandler(async (req, res) => {
    const result = await listAllFeedback(req.auth.token, req.query);
    if (result.nextCursor) res.set('X-Next-Cursor', result.nextCursor);
    res.json({
      success: true,
      data: wantsPagination(req.query) ? result : result.items,
      ...(wantsPagination(req.query) ? {} : { nextCursor: result.nextCursor }),
    });
  }),
);

router.patch(
  '/feedback/:id',
  validateBody(feedbackStatusSchema),
  asyncHandler(async (req, res) => {
    const feedback = await updateFeedbackStatus(req.auth.token, req.params.id, req.body.status);
    await safeRecordAudit(req.auth.token, {
      action: 'feedback.update',
      targetType: 'feedback',
      targetId: req.params.id,
      metadata: { status: req.body.status },
    });
    res.json({ success: true, data: feedback });
  }),
);

router.get(
  '/audit',
  asyncHandler(async (req, res) => {
    const result = await listAudit(req.auth.token, req.query);
    if (result.nextCursor) res.set('X-Next-Cursor', result.nextCursor);
    res.json({
      success: true,
      data: wantsPagination(req.query) ? result : result.items,
      ...(wantsPagination(req.query) ? {} : { nextCursor: result.nextCursor }),
    });
  }),
);

router.post(
  '/maintenance/prune',
  asyncHandler(async (req, res) => {
    const result = await pruneStaleData(req.auth.token);
    await safeRecordAudit(req.auth.token, {
      action: 'maintenance.prune',
      targetType: 'system',
      metadata: result,
    });
    res.json({ success: true, data: result });
  }),
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await searchAccounts(req.auth.token, String(req.query.search || '')),
    });
  }),
);

router.post(
  '/users/:id/promote',
  validateParams(userIdParamsSchema),
  asyncHandler(async (req, res) => {
    const result = await promoteAccount(req.auth.token, req.params.id);
    await safeRecordAudit(req.auth.token, {
      action: 'user.promote',
      targetType: 'user',
      targetId: req.params.id,
    });
    res.json({ success: true, data: result });
  }),
);

router.delete(
  '/users/:id',
  validateParams(userIdParamsSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteAccount(req.auth.token, req.auth.user.id, req.params.id);
    await safeRecordAudit(req.auth.token, {
      action: 'user.delete',
      targetType: 'user',
      targetId: req.params.id,
    });
    res.json({ success: true, data: result });
  }),
);

export default router;
