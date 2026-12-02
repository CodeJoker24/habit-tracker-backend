import assert from 'node:assert/strict';
import test from 'node:test';
import { deletionBlockReason } from '../src/utils/adminPolicy.js';

const actorId = '11111111-1111-1111-1111-111111111111';
const targetId = '22222222-2222-2222-2222-222222222222';

test('an administrator cannot delete their own account', () => {
  assert.equal(
    deletionBlockReason({ actorId, targetId: actorId, targetRole: 'admin' }),
    'You cannot delete your own account',
  );
});

test('administrator accounts cannot be deleted by another administrator', () => {
  assert.equal(
    deletionBlockReason({ actorId, targetId, targetRole: 'admin' }),
    'Administrator accounts cannot be deleted',
  );
});

test('regular accounts can be deleted', () => {
  assert.equal(deletionBlockReason({ actorId, targetId, targetRole: 'user' }), null);
});
