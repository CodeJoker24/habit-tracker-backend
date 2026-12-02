import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createFeedback,
  deleteFeedback,
  listFeedback,
} from '../services/feedback.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { feedbackSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await listFeedback(req.auth.token, req.auth.user.id),
    });
  }),
);

router.post(
  '/',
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
