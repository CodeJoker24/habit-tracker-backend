import { applyCursor, dataClient, decodeCursor, paginate, unwrap } from './supabaseData.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export const createFeedback = async (token, userId, values) =>
  unwrap(
    await dataClient(token)
      .from('feedback')
      .insert({ ...values, user_id: userId })
      .select()
      .single(),
    'Could not submit feedback',
  );

export const listFeedback = async (token, userId, options = {}) => {
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(options.limit) || DEFAULT_LIMIT));
  let query = dataClient(token)
    .from('feedback')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  query = applyCursor(query, decodeCursor(options.cursor), 'created_at');

  const rows = unwrap(await query, 'Could not load feedback');
  return paginate(rows, limit, 'created_at');
};

export const deleteFeedback = async (token, userId, id) =>
  unwrap(
    await dataClient(token)
      .from('feedback')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .maybeSingle(),
    'Could not delete feedback',
  );

export const listAllFeedback = async (token, options = {}) => {
  const client = dataClient(token);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(options.limit) || MAX_LIMIT));
  let query = client
    .from('feedback')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  query = applyCursor(query, decodeCursor(options.cursor), 'created_at');

  const rows = unwrap(await query, 'Could not load feedback');
  const page = paginate(rows, limit, 'created_at');

  const userIds = [...new Set(page.items.map((row) => row.user_id))];
  const profiles = userIds.length
    ? unwrap(
        await client.from('profiles').select('id, email, full_name').in('id', userIds),
        'Could not load feedback authors',
      )
    : [];
  const authors = new Map(profiles.map((profile) => [profile.id, profile]));

  return {
    items: page.items.map((row) => ({
      ...row,
      email: authors.get(row.user_id)?.email || null,
      name: authors.get(row.user_id)?.full_name || null,
    })),
    nextCursor: page.nextCursor,
  };
};

export const updateFeedbackStatus = async (token, id, status) =>
  unwrap(
    await dataClient(token)
      .from('feedback')
      .update({ status })
      .eq('id', id)
      .select()
      .single(),
    'Could not update feedback',
  );
