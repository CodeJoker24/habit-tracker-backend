import { Router } from 'express';
import { authenticate, requireActive } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimit.js';
import { getAnalytics } from '../services/analytics.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const analyticsLimiter = createUserRateLimiter(undefined, {
  windowMs: 60 * 1000,
  limit: 60,
  keyPrefix: 'analytics',
});

router.use(authenticate, requireActive, analyticsLimiter);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getAnalytics(req.auth.token) });
  }),
);

export default router;
