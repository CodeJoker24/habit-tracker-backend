import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { safeRecompute } from '../services/gamification.service.js';
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  setTaskStatus,
  updateTask,
} from '../services/task.service.js';
import { wantsPagination } from '../services/supabaseData.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createTaskSchema, taskStatusSchema, updateTaskSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive, createUserRateLimiter(), idempotency);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await listTasks(req.auth.token, req.query);
    if (result.nextCursor) res.set('X-Next-Cursor', result.nextCursor);
    res.json({
      success: true,
      data: wantsPagination(req.query) ? result : result.items,
      ...(wantsPagination(req.query) ? {} : { nextCursor: result.nextCursor }),
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getTask(req.auth.token, req.params.id) });
  }),
);

router.post(
  '/',
  validateBody(createTaskSchema),
  asyncHandler(async (req, res) => {
    const task = await createTask(req.auth.token, req.body);
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.status(201).json({ success: true, data: task });
  }),
);

router.put(
  '/:id',
  validateBody(updateTaskSchema),
  asyncHandler(async (req, res) => {
    const task = await updateTask(req.auth.token, req.params.id, req.body, req.get('X-Base-Version'));
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, data: task });
  }),
);

router.patch(
  '/:id/status',
  validateBody(taskStatusSchema),
  asyncHandler(async (req, res) => {
    const task = await setTaskStatus(
      req.auth.token,
      req.params.id,
      req.body.status,
      req.get('X-Base-Version'),
    );
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, data: task });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await deleteTask(req.auth.token, req.params.id);
    await safeRecompute(req.auth.token, req.auth.user.id);
    res.json({ success: true, message: 'Task deleted' });
  }),
);

export default router;
