export const DEFAULT_INVITE_TTL_MS = 30 * 60 * 1000;

export function inviteExpiresAt(createdAt = Date.now(), ttlMs = DEFAULT_INVITE_TTL_MS) {
  const created = typeof createdAt === 'number' ? createdAt : Date.parse(createdAt);
  return new Date((Number.isFinite(created) ? created : Date.now()) + ttlMs).toISOString();
}

export function createGameInvite({
  id,
  roomId,
  gameName,
  senderUid,
  senderName,
  recipientUid,
  now = Date.now(),
  ttlMs = DEFAULT_INVITE_TTL_MS,
}) {
  const createdAt = new Date(now).toISOString();
  return {
    id: id || `${now}_mp_${Math.random().toString(36).slice(2)}`,
    sender_uid: String(senderUid),
    sender_name: senderName,
    recipient_uid: recipientUid == null ? null : String(recipientUid),
    type: 'game_invite',
    room_id: roomId,
    game_name: gameName,
    status: 'pending',
    text: `🎮 ${senderName} invited you to play "${gameName}"!`,
    created_at: createdAt,
    expires_at: inviteExpiresAt(now, ttlMs),
  };
}

export function inviteStatus(invite, now = Date.now()) {
  if (!invite) return 'unavailable';
  if (invite.status === 'declined') return 'declined';
  if (invite.status === 'accepted' || invite.status === 'joined') return invite.status;
  const expiresAt = Date.parse(invite.expires_at || '');
  if (Number.isFinite(expiresAt) && expiresAt <= new Date(now).getTime()) return 'expired';
  if (!invite.room_id) return 'unavailable';
  return 'pending';
}

export function gameInviteURL(baseUrl, invite) {
  if (!invite?.room_id) return null;
  const url = new URL(`${baseUrl}/play/`, location.origin);
  url.searchParams.set('room', invite.room_id);
  if (invite.expires_at) url.searchParams.set('expires', invite.expires_at);
  url.searchParams.set('invite', invite.id || '');
  if (invite.status) url.searchParams.set('invite_status', invite.status);
  url.hash = 'game-builder';
  return url.href;
}
