import { createUserClient } from '../config/supabase.js';
import { createError } from '../utils/httpError.js';

export const dataClient = (token) => createUserClient(token);

export const unwrap = (result, message = 'Could not load data') => {
  if (!result.error) return result.data;

  const { error } = result;
  if (!error.code) throw createError(503, 'Data service is unavailable');
  if (error.code === 'PGRST116') throw createError(404, message);
  throw createError(400, error.message || message);
};

export const fetchAll = async (client, table, message, order) => {
  const size = 1000;
  const rows = [];
  let from = 0;

  for (;;) {
    let query = client.from(table).select('*');
    if (order) query = query.order(order.column, { ascending: order.ascending !== false });
    const batch = unwrap(await query.range(from, from + size - 1), message);
    rows.push(...batch);
    if (batch.length < size) break;
    from += size;
    if (from >= 20000) break;
  }

  return rows;
};

export const wantsPagination = (query = {}) =>
  query.paginated === 'true' || Boolean(query.cursor);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const decodeCursor = (value) => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    if (typeof parsed?.ts !== 'string' || typeof parsed?.id !== 'string') return null;
    if (!UUID_PATTERN.test(parsed.id)) return null;
    const timestamp = new Date(parsed.ts);
    if (Number.isNaN(timestamp.getTime())) return null;
    return { ...parsed, ts: timestamp.toISOString() };
  } catch {
    return null;
  }
};

export const encodeCursor = (row, field) => {
  if (!row?.[field] || !row?.id) return null;
  const cursor = { ts: new Date(row[field]).toISOString(), id: row.id, field };
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
};

export const applyCursor = (query, cursor, field) => {
  if (!cursor || cursor.field !== field) return query;
  const timestamp = new Date(cursor.ts).toISOString();
  return query.or(`${field}.lt.${timestamp},and(${field}.eq.${timestamp},id.lt.${cursor.id})`);
};

export const paginate = (rows, limit, field) => {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last, field) : null,
  };
};
