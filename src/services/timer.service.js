import { applyCursor, dataClient, decodeCursor, paginate, unwrap } from './supabaseData.js';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;

export const listSessions = async (token, userId, options = {}) => {
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(options.limit) || DEFAULT_LIMIT));
  let query = dataClient(token)
    .from('timer_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('ended_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  query = applyCursor(query, decodeCursor(options.cursor), 'ended_at');

  const rows = unwrap(await query, 'Could not load timer sessions');
  return paginate(rows, limit, 'ended_at');
};

export const createSession = async (token, values) => {
  const result = await dataClient(token).from('timer_sessions').insert(values).select().single();
  return unwrap(result, 'Could not save timer session');
};

export const deleteSession = async (token, userId, id) =>
  unwrap(
    await dataClient(token)
      .from('timer_sessions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .maybeSingle(),
    'Could not delete timer session',
  );

export const deleteAllSessions = async (token, userId) =>
  unwrap(
    await dataClient(token).from('timer_sessions').delete().eq('user_id', userId).select(),
    'Could not clear timer sessions',
  );
