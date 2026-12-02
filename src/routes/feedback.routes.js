import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  createFeedback,
  deleteFeedback,
  listFeedback,
} from '../services/feedback.service.js';
import { wantsPagination } from '../services/supabaseData.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { feedbackSchema } from '../utils/validation.js';

const router = Router();

const feedbackWriteLimiter = createUserRateLimiter(undefined, {
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyPrefix: 'feedback-write',
  message: { success: false, message: 'Too much feedback in a short period. Please try again later.' },
});

router.use(authenticate, requireActive, createUserRateLimiter());

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await listFeedback(req.auth.token, req.auth.user.id, req.query);
    if (result.nextCursor) res.set('X-Next-Cursor', result.nextCursor);
    res.json({
      success: true,
      data: wantsPagination(req.query) ? result : result.items,
      ...(wantsPagination(req.query) ? {} : { nextCursor: result.nextCursor }),
    });
  }),
);

router.post(
  '/',
  feedbackWriteLimiter,
  validateBody(feedbackSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({
      success: true,
      data: await createFeedback(req.auth.token, req.auth.user.id, req.body),
    });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await deleteFeedback(req.auth.token, req.auth.user.id, req.params.id),
    });
  }),
);

export default router;
