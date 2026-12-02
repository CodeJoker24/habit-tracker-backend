import { dataClient, unwrap } from './supabaseData.js';

const sessionCutoff = () => new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

export const listSessions = async (token, userId) => {
  const client = dataClient(token);
  const prunedResult = await client
    .from('timer_sessions')
    .delete()
    .eq('user_id', userId)
    .lt('ended_at', sessionCutoff())
    .select('id');
  const sessions = unwrap(
    await client
      .from('timer_sessions')
      .select('*')
      .order('ended_at', { ascending: false })
      .limit(50),
    'Could not load timer sessions',
  );
  return { sessions, pruned: prunedResult.data?.length ?? 0 };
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
