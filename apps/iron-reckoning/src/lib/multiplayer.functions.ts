import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { Email } from 'zitejs/email';

const has = (v: string | string[] | null | undefined, id: string) => [v ?? []].flat().includes(id);
const first = (v: string | string[] | null | undefined) => [v ?? []].flat()[0] ?? '';
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 16);
const ONLINE_MS = 45_000;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

async function profileOf(userId: string) {
  const { records } = await zite.playerProfiles.findAll({ filters: { player: userId }, limit: 1 });
  return records[0] ?? null;
}
async function roomFor(roomCode: string, userId: string) {
  const { records } = await zite.matchRooms.findAll({ filters: { roomCode }, limit: 1 });
  const r = records[0];
  if (!r || (!has(r.host, userId) && !has(r.guest, userId))) throw new ZiteError('NOT_FOUND', 'That match no longer exists');
  return r;
}
async function befriend(a: string, b: string) {
  if (a === b) return;
  await zite.friendships.bulkCreate({ records: [{ pairKey: `${a}|${b}`, player: a, friend: b }, { pairKey: `${b}|${a}`, player: b, friend: a }], matchOn: ['pairKey'] });
}

export const heartbeat = signedInFn({ method: 'POST', description: 'Marks the player online and returns match challenges waiting for them' })
  .handler(async ({ context }) => {
    const me = context.user.id;
    const p = await profileOf(me);
    if (p) await zite.playerProfiles.update({ id: p.id, record: { lastSeen: new Date().toISOString() } });
    const { records } = await zite.matchRooms.findAll({ filters: { guest: me, status: 'Waiting' }, limit: 10 });
    const fresh = records.filter(r => Date.now() - new Date(r.created ?? 0).getTime() < 3 * 60_000);
    return Promise.all(fresh.map(async r => ({ roomCode: r.roomCode ?? '', from: (await profileOf(first(r.host)))?.callsign ?? 'A friend' })));
  });

export const listFriends = signedInFn({ method: 'GET', description: "Lists the player's friends with their online status" })
  .handler(async ({ context }) => {
    const { records } = await zite.friendships.findAll({ filters: { player: context.user.id }, limit: 200 });
    const rows = await Promise.all(records.map(async f => {
      const id = first(f.friend); const p = await profileOf(id);
      const seen = p?.lastSeen ? new Date(p.lastSeen).getTime() : 0;
      return { id, name: p?.callsign || 'Player', online: Date.now() - seen < ONLINE_MS, lastSeen: p?.lastSeen ?? null };
    }));
    return rows.filter(r => r.id).sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  });

export const removeFriend = signedInFn({ method: 'POST', description: 'Removes a friend from both players\u2019 lists' })
  .validator(z.object({ friendId: z.string() }))
  .handler(async ({ data, context }) => {
    const me = context.user.id;
    const { records } = await zite.friendships.findAll({ filters: { pairKey: `${me}|${data.friendId}` }, limit: 1 });
    const { records: back } = await zite.friendships.findAll({ filters: { pairKey: `${data.friendId}|${me}` }, limit: 1 });
    await Promise.all([...records, ...back].map(r => zite.friendships.delete({ id: r.id })));
  });

const settingsSchema = z.object({ mapId: z.string().max(60), bots: z.array(z.object({ name: z.string().max(30), hero: z.number().int(), skill: z.number().int().min(0).max(4) })).max(10), fragLimit: z.number().int().min(1).max(200), timeLimit: z.number().int().min(60).max(3600), hostHero: z.number().int(), hostName: z.string().max(30) });

export const inviteByEmail = signedInFn({ method: 'POST', description: 'Emails a friend an invite to join a match and become friends' })
  .validator(z.object({ email: z.email({ error: 'Enter a valid email' }), settings: settingsSchema }))
  .handler(async ({ data, context }) => {
    const me = context.user;
    if (data.email.toLowerCase() === me.email.toLowerCase()) throw new ZiteError('BAD_REQUEST', "You can't invite yourself");
    const roomCode = code(), inviteCode = code();
    await zite.matchRooms.create({ record: { roomCode, host: me.id, status: 'Waiting', settings: JSON.stringify(data.settings) } });
    await zite.gameInvites.create({ record: { inviteCode, invitedBy: me.id, inviteeEmail: data.email, status: 'Pending', roomCode } });
    const name = esc(data.settings.hostName || me.firstName || 'A friend');
    const link = `${process.env.ZITE_APP_URL}/?invite=${inviteCode}`;
    await Email.send({
      to: data.email, subject: `${data.settings.hostName || 'A friend'} challenged you to Arena Shooter`,
      html: `<h2>${name} wants to fight you in the arena</h2><p>Join their match, and you'll be added to each other's friends so you can play again any time.</p><p><a href="${link}" class="button">Join the match</a></p><p style="color:#888">The match waits for about 10 minutes. After that, the link still adds you as friends.</p>`,
    });
    return { roomCode };
  });

export const acceptInvite = signedInFn({ method: 'POST', description: 'Accepts an emailed invite: adds the friend and joins their match if it is still open' })
  .validator(z.object({ inviteCode: z.string().min(4).max(40) }))
  .handler(async ({ data, context }) => {
    const me = context.user.id;
    const { records } = await zite.gameInvites.findAll({ filters: { inviteCode: data.inviteCode }, limit: 1 });
    const inv = records[0]; if (!inv) throw new ZiteError('NOT_FOUND', 'That invite link is not valid');
    const host = first(inv.invitedBy); if (host === me) throw new ZiteError('BAD_REQUEST', 'This is your own invite');
    await befriend(me, host);
    if (inv.status !== 'Accepted') await zite.gameInvites.update({ id: inv.id, record: { status: 'Accepted' } });
    const { records: rooms } = await zite.matchRooms.findAll({ filters: { roomCode: inv.roomCode ?? '' }, limit: 1 });
    const room = rooms[0];
    const open = room && room.status === 'Waiting' && !first(room.guest) && Date.now() - new Date(room.created ?? 0).getTime() < 10 * 60_000;
    if (open) await zite.matchRooms.update({ id: room.id, record: { guest: me } });
    return { roomCode: open ? room.roomCode ?? null : null, friend: (await profileOf(host))?.callsign ?? 'Your friend' };
  });

export const challengeFriend = signedInFn({ method: 'POST', description: 'Opens a match and asks a friend to join it' })
  .validator(z.object({ friendId: z.string(), settings: settingsSchema }))
  .handler(async ({ data, context }) => {
    const { records } = await zite.friendships.findAll({ filters: { pairKey: `${context.user.id}|${data.friendId}` }, limit: 1 });
    if (!records[0]) throw new ZiteError('FORBIDDEN', 'You can only challenge friends');
    const roomCode = code();
    await zite.matchRooms.create({ record: { roomCode, host: context.user.id, guest: data.friendId, status: 'Waiting', settings: JSON.stringify(data.settings) } });
    return { roomCode };
  });

export const getRoom = signedInFn({ method: 'GET', description: 'Reads a match room so both players can connect' })
  .validator(z.object({ roomCode: z.string() }))
  .handler(async ({ data, context }) => {
    const r = await roomFor(data.roomCode, context.user.id);
    return { role: has(r.host, context.user.id) ? 'host' as const : 'guest' as const, status: r.status ?? 'Waiting', settings: r.settings ?? '{}', hostSignal: r.hostSignal ?? '', guestSignal: r.guestSignal ?? '', hasGuest: !!first(r.guest) };
  });

export const postSignal = signedInFn({ method: 'POST', description: 'Stores one side of the connection handshake for a match room' })
  .validator(z.object({ roomCode: z.string(), signal: z.string().max(60_000) }))
  .handler(async ({ data, context }) => {
    const r = await roomFor(data.roomCode, context.user.id);
    const host = has(r.host, context.user.id);
    await zite.matchRooms.update({ id: r.id, record: host ? { hostSignal: data.signal, guestSignal: '', status: 'Connecting' } : { guestSignal: data.signal, status: 'Playing' } });
  });

export const closeRoom = signedInFn({ method: 'POST', description: 'Closes a match room or declines a challenge' })
  .validator(z.object({ roomCode: z.string() }))
  .handler(async ({ data, context }) => {
    const r = await roomFor(data.roomCode, context.user.id);
    await zite.matchRooms.update({ id: r.id, record: { status: 'Closed' } });
  });
