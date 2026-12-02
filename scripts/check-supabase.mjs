import 'dotenv/config';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
const timeoutMs = Number(process.env.SUPABASE_CHECK_TIMEOUT_MS) || 15000;
const maxAttempts = Number(process.env.SUPABASE_CHECK_RETRIES) || 3;

if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_ANON_KEY must be set in backend/.env');
  process.exit(1);
}

const baseHeaders = { apikey: key, Authorization: `Bearer ${key}` };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const request = async (path, init) => {
  const response = await fetch(`${url}${path}`, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: { ...baseHeaders, ...init.headers },
  });
  const body = await response.text();
  return { response, body };
};

const check = async (label, path, expected, init = {}) => {
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const { response, body } = await request(path, init);
      const retryable = [502, 503, 504].includes(response.status);

      if (retryable && attempt < maxAttempts) {
        lastError = new Error(`HTTP ${response.status}`);
        await sleep(500 * attempt);
        continue;
      }

      const passed = expected.includes(response.status);
      console.log(`${passed ? 'PASS' : 'FAIL'} ${label}: ${response.status} ${body.slice(0, 180)}`);
      return passed;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await sleep(500 * attempt);
        continue;
      }
    }
  }

  const reason = lastError?.cause?.code || lastError?.message || 'unknown error';
  console.log(
    `FAIL ${label}: could not reach Supabase after ${maxAttempts} attempts (${reason}). ` +
      `Check your network, DNS and SUPABASE_URL (${url}).`,
  );
  return false;
};

const results = await Promise.all([
  check('Auth service', '/auth/v1/health', [200]),
  check('Profiles table', '/rest/v1/profiles?select=id&limit=1', [200]),
  check('Profile fields (0005)', '/rest/v1/profiles?select=username&limit=1', [200]),
  check('Badge fields (0005)', '/rest/v1/badges?select=rarity&limit=1', [200]),
  check('Record versions (0005)', '/rest/v1/tasks?select=version&limit=1', [200]),
  check(
    'Public profile RPC blocks anon',
    '/rest/v1/rpc/get_public_profile',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_username":"test"}' },
  ),
  check(
    'Admin RPC blocks anon',
    '/rest/v1/rpc/admin_summary',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  ),
  check(
    'Badge award RPC blocks anon (0006)',
    '/rest/v1/rpc/admin_award_badge',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_user_id":"00000000-0000-0000-0000-000000000000","p_badge_id":"00000000-0000-0000-0000-000000000000"}' },
  ),
  check(
    'User search RPC blocks anon (0006)',
    '/rest/v1/rpc/admin_search_users',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_search":"test"}' },
  ),
  check(
    'Deletion RPC blocks anon (0006)',
    '/rest/v1/rpc/admin_delete_user',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_user_id":"00000000-0000-0000-0000-000000000000"}' },
  ),
  check(
    'Promotion RPC blocks anon (0010)',
    '/rest/v1/rpc/admin_promote_user',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_user_id":"00000000-0000-0000-0000-000000000000"}' },
  ),
  check(
    'Account search RPC blocks anon (0010)',
    '/rest/v1/rpc/admin_search_accounts',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"p_search":"test"}' },
  ),
  check(
    'Audit RPC blocks anon (0009)',
    '/rest/v1/rpc/admin_record_audit',
    [401, 403],
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"p_action":"test","p_target_type":"system","p_target_id":null,"p_metadata":{}}',
    },
  ),
  check(
    'Retention RPC blocks anon (0009)',
    '/rest/v1/rpc/admin_prune_stale_data',
    [401, 403],
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  ),
]);

process.exitCode = results.every(Boolean) ? 0 : 1;
