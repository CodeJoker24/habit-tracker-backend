import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  getProfile,
  getProfileOverview,
  getPublicProfile,
  requestAccountDeletion,
  updateProfile,
} from '../services/profile.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createError } from '../utils/httpError.js';
import { profileUpdateSchema } from '../utils/validation.js';

const router = Router();

router.use(authenticate, requireActive, createUserRateLimiter());

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getProfile(req.auth.token, req.auth.user.id) });
  }),
);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getProfileOverview(req.auth.token, req.auth.user.id) });
  }),
);

router.get(
  '/public/:username',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getPublicProfile(req.auth.token, req.params.username) });
  }),
);

router.put(
  '/',
  validateBody(profileUpdateSchema),
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await updateProfile(req.auth.token, req.auth.user.id, req.body),
    });
  }),
);

router.post(
  '/deletion-request',
  asyncHandler(async (req, res) => {
    if (req.auth.profile.role === 'admin') {
      throw createError(403, 'Administrator accounts cannot request deletion');
    }
    res.json({
      success: true,
      data: await requestAccountDeletion(req.auth.token, req.auth.user.id),
    });
  }),
);

export default router;
