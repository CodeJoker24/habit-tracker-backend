import { logger } from '../utils/logger.js';

export const notFound = (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found', requestId: req.requestId });
};

export const errorHandler = (error, req, res, next) => {
  const status = Number.isInteger(error.status) ? error.status : 500;
  const meta = {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    status,
  };

  if (status >= 500) logger.error(error.message, { ...meta, stack: error.stack });
  else logger.warn(error.message, meta);

  res.status(status).json({
    success: false,
    message: status === 500 ? 'Internal server error' : error.message,
    requestId: req.requestId,
    ...(error.details ? { details: error.details } : {}),
  });
};
