import { createUserClient } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logger } from '../utils/logger.js';

const mutations = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const idempotency = asyncHandler(async (req, res, next) => {
  const operationId = req.get('X-Operation-Id');
  if (!mutations.has(req.method) || !operationId || operationId.length > 200) return next();

  const client = createUserClient(req.auth.token);
  const receipt = await client
    .from('operation_receipts')
    .select('result')
    .eq('operation_id', operationId)
    .maybeSingle();

  if (receipt.data) {
    res.set('X-Idempotent-Replay', 'true');
    return res.json(receipt.data.result);
  }

  const originalJson = res.json.bind(res);
  res.json = (value) => {
    if (res.statusCode < 200 || res.statusCode >= 300) return originalJson(value);

    client
      .from('operation_receipts')
      .insert({ operation_id: operationId, result: value })
      .then(({ error }) => {
        if (error && error.code !== '23505') {
          logger.warn('Could not persist idempotency receipt', {
            requestId: req.requestId,
            operationId,
            code: error.code,
          });
        }
        originalJson(value);
      })
      .catch((error) => {
        logger.warn('Could not persist idempotency receipt', {
          requestId: req.requestId,
          operationId,
          message: error.message,
        });
        originalJson(value);
      });

    return res;
  };

  return next();
});
