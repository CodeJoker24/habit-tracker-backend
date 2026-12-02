import { dataClient, unwrap } from './supabaseData.js';

export const createFeedback = async (token, userId, values) =>
  unwrap(
    await dataClient(token)
      .from('feedback')
      .insert({ ...values, user_id: userId })
      .select()
      .single(),
    'Could not submit feedback',
  );

export const listFeedback = async (token, userId) =>
  unwrap(
    await dataClient(token)
      .from('feedback')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
    'Could not load feedback',
  );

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

export const listAllFeedback = async (token) => {
  const client = dataClient(token);
  const rows = unwrap(
    await client
      .from('feedback')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    'Could not load feedback',
  );

  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const profiles = userIds.length
    ? unwrap(
        await client.from('profiles').select('id, email, full_name').in('id', userIds),
        'Could not load feedback authors',
      )
    : [];
  const authors = new Map(profiles.map((profile) => [profile.id, profile]));

  return rows.map((row) => ({
    ...row,
    email: authors.get(row.user_id)?.email || null,
    name: authors.get(row.user_id)?.full_name || null,
  }));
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
