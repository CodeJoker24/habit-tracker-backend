import { checkDatabase } from '../config/database.js';
import { redisReady } from '../config/redis.js';
import { supabase } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const buildReport = (database, redisAvailable) => ({
  uptime: process.uptime(),
  instance: process.env.INSTANCE_ID || String(process.pid),
  ready: database,
  services: {
    database: database ? 'connected' : 'unavailable',
    redis: redisAvailable ? 'connected' : 'unavailable',
    supabase: supabase ? 'configured' : 'unavailable',
  },
});

export const getHealth = asyncHandler(async (req, res) => {
  const database = await checkDatabase();
  const report = buildReport(database, redisReady);

  res.status(200).json({
    success: true,
    data: {
      ...report,
      status: database && redisReady ? 'ok' : 'degraded',
    },
  });
});

export const getReadiness = asyncHandler(async (req, res) => {
  const database = await checkDatabase();
  const report = buildReport(database, redisReady);
  const status = !database ? 'error' : redisReady ? 'ok' : 'degraded';

  res.status(database ? 200 : 503).json({
    success: database,
    data: { ...report, status },
  });
});
