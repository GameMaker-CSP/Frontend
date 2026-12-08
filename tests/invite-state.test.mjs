import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameInvite, inviteStatus, inviteExpiresAt} from '../assets/js/uesl-community/invite-state.mjs';

test('a parameterized game invitation is pending while joinable and expires independently', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const invite = createGameInvite({
    roomId: 'ROOM-42',
    gameName: 'Maze',
    senderUid: 7,
    senderName: 'Ishan',
    recipientUid: 8,
    now,
  });
  assert.equal(inviteStatus(invite, now), 'pending');
  assert.equal(inviteStatus(invite, Date.parse(invite.expires_at)), 'expired');
  assert.equal(inviteExpiresAt(now, 60_000), '2026-12-08T12:01:00.000Z');
});

test('declined and unavailable invitations have explicit outcomes', () => {
  const now = Date.now();
  assert.equal(inviteStatus({status: 'declined', room_id: 'ROOM'}, now), 'declined');
  assert.equal(inviteStatus({status: 'pending', room_id: ''}, now), 'unavailable');
  assert.equal(inviteStatus(null, now), 'unavailable');
});
