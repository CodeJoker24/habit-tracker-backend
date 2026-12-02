import { createUserClient } from '../config/supabase.js';
import { createError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';
import { applyCursor, decodeCursor, paginate, unwrap } from './supabaseData.js';

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

export const recordAudit = async (token, { action, targetType, targetId, metadata }) => {
  const { data, error } = await createUserClient(token).rpc('admin_record_audit', {
    p_action: action,
    p_target_type: targetType,
    p_target_id: targetId ?? null,
    p_metadata: metadata ?? {},
  });

  if (error) throw createError(400, error.message || 'Could not record the audit entry');
  return data;
};

export const safeRecordAudit = async (token, entry) => {
  try {
    return await recordAudit(token, entry);
  } catch (error) {
    logger.warn('Could not record admin audit entry', {
      action: entry.action,
      targetType: entry.targetType,
      message: error.message,
    });
    return null;
  }
};

export const listAudit = async (token, options = {}) => {
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(options.limit) || DEFAULT_LIMIT));
  let query = createUserClient(token)
    .from('admin_audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  query = applyCursor(query, decodeCursor(options.cursor), 'created_at');

  const rows = unwrap(await query, 'Could not load the audit log');
  return paginate(rows, limit, 'created_at');
};

export const pruneStaleData = async (token) => {
  const { data, error } = await createUserClient(token).rpc('admin_prune_stale_data');
  if (error) throw createError(400, error.message || 'Could not run retention cleanup');
  return data ?? {};
};
