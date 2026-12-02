import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCursor,
  decodeCursor,
  encodeCursor,
  paginate,
  wantsPagination,
} from '../src/services/supabaseData.js';

const row = (id, createdAt) => ({ id, created_at: createdAt });

test('encodeCursor and decodeCursor round-trip', () => {
  const cursor = encodeCursor(row('11111111-1111-1111-1111-111111111111', '2026-05-04T10:30:00.000Z'), 'created_at');
  assert.equal(typeof cursor, 'string');

  const decoded = decodeCursor(cursor);
  assert.equal(decoded.id, '11111111-1111-1111-1111-111111111111');
  assert.equal(decoded.ts, '2026-05-04T10:30:00.000Z');
  assert.equal(decoded.field, 'created_at');
});

test('decodeCursor rejects malformed values', () => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

  assert.equal(decodeCursor('not-a-cursor'), null);
  assert.equal(decodeCursor(''), null);
  assert.equal(decodeCursor(undefined), null);
  assert.equal(decodeCursor(Buffer.from('{"id":1}').toString('base64url')), null);
  assert.equal(decodeCursor(encode({ ts: 'not-a-date', id: '11111111-1111-1111-1111-111111111111' })), null);
  assert.equal(decodeCursor(encode({ ts: '2026-05-04T10:30:00.000Z', id: '../../etc' })), null);
});

test('paginate reports a next cursor only when more rows exist', () => {
  const rows = [
    row('a', '2026-05-04T10:00:00.000Z'),
    row('b', '2026-05-03T10:00:00.000Z'),
    row('c', '2026-05-02T10:00:00.000Z'),
  ];

  const first = paginate(rows, 2, 'created_at');
  assert.deepEqual(first.items.map((item) => item.id), ['a', 'b']);
  assert.ok(first.nextCursor);

  const second = paginate([rows[2]], 2, 'created_at');
  assert.deepEqual(second.items.map((item) => item.id), ['c']);
  assert.equal(second.nextCursor, null);
});

test('applyCursor builds a keyset filter for the matching field', () => {
  const calls = [];
  const query = { or: (expression) => { calls.push(expression); return query; } };
  const cursor = { ts: '2026-05-04T10:00:00.000Z', id: 'abc', field: 'created_at' };

  applyCursor(query, cursor, 'created_at');
  assert.equal(calls.length, 1);
  assert.match(calls[0], /created_at\.lt\.2026-05-04T10:00:00\.000Z/);
  assert.match(calls[0], /id\.lt\.abc/);

  applyCursor(query, cursor, 'ended_at');
  assert.equal(calls.length, 1);
});

test('wantsPagination only opts in with a cursor or explicit flag', () => {
  assert.equal(wantsPagination({}), false);
  assert.equal(wantsPagination({ cursor: 'abc' }), true);
  assert.equal(wantsPagination({ paginated: 'true' }), true);
});
