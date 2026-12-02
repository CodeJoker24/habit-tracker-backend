import { createUserClient } from '../config/supabase.js';
import { deletionBlockReason } from '../utils/adminPolicy.js';
import { createError } from '../utils/httpError.js';

export const searchAccounts = async (token, search) => {
  const { data, error } = await createUserClient(token).rpc('admin_search_accounts', {
    p_search: (search || '').slice(0, 120),
  });
  if (error) throw createError(400, error.message || 'Could not search accounts');
  return data || [];
};

export const promoteAccount = async (token, userId) => {
  const { data, error } = await createUserClient(token).rpc('admin_promote_user', {
    p_user_id: userId,
  });
  if (error) throw createError(400, error.message || 'Could not promote the account');

  if (data === 'not_found') throw createError(404, 'Account not found');
  if (data === 'inactive') throw createError(409, 'Suspended accounts cannot be promoted');
  if (data === 'already_admin') throw createError(409, 'Account is already an administrator');
  if (data !== 'promoted') throw createError(503, 'Could not promote the account');

  return { promoted: true };
};

export const deleteAccount = async (token, actorId, targetId) => {
  const client = createUserClient(token);
  const { data: target, error: lookupError } = await client
    .from('profiles')
    .select('role')
    .eq('id', targetId)
    .maybeSingle();

  if (lookupError) throw createError(503, 'Could not load the account');
  if (!target) throw createError(404, 'Account not found');

  const blocked = deletionBlockReason({ actorId, targetId, targetRole: target.role });
  if (blocked) throw createError(400, blocked);

  const { data, error } = await client.rpc('admin_delete_user', { p_user_id: targetId });
  if (error) throw createError(400, error.message || 'Could not delete the account');
  if (!data) throw createError(404, 'Account not found');

  return { deleted: true };
};
