import { logger } from '../utils/logger.js';

const SLOW_REQUEST_MS = 1000;

export const requestLogger = (req, res, next) => {
  const started = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const meta = {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(1)),
    };

    if (durationMs >= SLOW_REQUEST_MS) logger.warn('Slow request', meta);
    else logger.debug('Request completed', meta);
  });

  next();
};
