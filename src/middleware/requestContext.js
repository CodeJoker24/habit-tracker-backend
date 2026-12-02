import { randomUUID } from 'node:crypto';

export const requestContext = (req, res, next) => {
  const incoming = req.get('X-Request-Id');
  const requestId = incoming && incoming.length <= 100 ? incoming : randomUUID();
  req.requestId = requestId;
  res.set('X-Request-Id', requestId);
  next();
};
