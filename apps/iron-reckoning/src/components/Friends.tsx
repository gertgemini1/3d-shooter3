import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, Mail, Swords, UserMinus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Input } from '@project/components/ui/input';
import { challengeFriend, inviteByEmail, listFriends, removeFriend } from '../lib/multiplayer.functions';
import type { Settings } from '../game/settings';
import type { Profile } from '../game/economy';
import { FIELD, PlatePanel, Scene, SceneHeader } from './Scene';

export const roomSettings = (s: Settings, p: Profile) => ({ mapId: s.mapId, bots: s.bots.slice(0, 10), fragLimit: s.fragLimit, timeLimit: s.timeLimit, hostHero: s.hero, hostName: p.callsign });
const emailSchema = z.email({ error: 'Enter a valid email address' });

interface Props { signedIn: boolean; signIn: () => void; settings: Settings; profile: Profile; onBack: () => void; onRoom: (roomCode: string) => void }

export function Friends({ signedIn, signIn, settings, profile, onBack, onRoom }: Props) {
  return (
    <Scene className="max-w-3xl">
      <SceneHeader title="Play with friends" onBack={onBack} />
      <p className="-mt-4 mb-8 font-cond text-lg font-semibold text-white/70">Invite someone by email or challenge a friend who's online. Matches use your current map, rules and bots from Deploy.</p>
      {signedIn ? <FriendsBody settings={settings} profile={profile} onRoom={onRoom} /> : (
        <PlatePanel title="Sign in required">
          <p className="font-cond text-lg font-semibold text-white/75">Sign in to add friends and play together.</p>
          <button onClick={signIn} className="plate is-on flex items-center gap-2 px-8 py-2.5 font-display text-2xl uppercase"><LogIn className="h-5 w-5" /> Sign in</button>
        </PlatePanel>
      )}
    </Scene>
  );
}

function FriendsBody({ settings, profile, onRoom }: { settings: Settings; profile: Profile; onRoom: (c: string) => void }) {
  const qc = useQueryClient();
  const friends = useQuery({ queryKey: ['friendships', 'mine'], queryFn: () => listFriends(), refetchInterval: 15000 });
  const [email, setEmail] = useState(''); const [err, setErr] = useState('');
  const invite = useMutation({
    mutationFn: (to: string) => inviteByEmail({ data: { email: to, settings: roomSettings(settings, profile) } }),
    onSuccess: r => { toast.success(`Invite sent to ${email}`); setEmail(''); onRoom(r.roomCode); },
    onError: e => toast.error(e.message),
  });
  const challenge = useMutation({ mutationFn: (friendId: string) => challengeFriend({ data: { friendId, settings: roomSettings(settings, profile) } }), onSuccess: r => onRoom(r.roomCode), onError: e => toast.error(e.message) });
  const remove = useMutation({ mutationFn: (friendId: string) => removeFriend({ data: { friendId } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['friendships'] }), onError: e => toast.error(e.message) });
  const send = (e: React.FormEvent) => { e.preventDefault(); const r = emailSchema.safeParse(email.trim()); if (!r.success) { setErr(r.error.issues[0].message); return; } setErr(''); invite.mutate(r.data); };
  return (
    <>
      <PlatePanel title="Invite by email" icon={<Mail className="h-6 w-6 text-primary" />}>
        <form onSubmit={send}>
          <div className="flex flex-col gap-3 sm:flex-row"><Input value={email} onChange={e => setEmail(e.target.value)} placeholder="friend@example.com" aria-label="Friend's email" className={`h-11 min-w-0 ${FIELD}`} /><button type="submit" disabled={invite.isPending} className="plate is-on shrink-0 px-8 py-2 font-display text-xl uppercase disabled:opacity-60">{invite.isPending ? 'Sending…' : 'Send & wait'}</button></div>
          {err && <p className="mt-2 font-cond font-semibold text-destructive">{err}</p>}
          <p className="mt-3 font-cond text-sm font-semibold text-white/55">They get a link that adds you as friends and drops them into your match.</p>
        </form>
      </PlatePanel>
      <PlatePanel title="Friends" icon={<Users className="h-6 w-6 text-primary" />} className="mt-8">
        {friends.isLoading ? <p className="font-cond text-lg text-white/60">Loading…</p> : !friends.data?.length ? <p className="rounded border-2 border-dashed border-white/20 bg-black/40 p-6 text-center font-cond text-lg font-semibold text-white/60">No friends yet. Send an invite above.</p> : (
          <ul className="space-y-2.5">{friends.data.map(f => (
            <li key={f.id} className="flex items-center gap-3 rounded border-2 border-black/70 bg-black/45 px-4 py-2.5">
              <span className={`h-3 w-3 shrink-0 rounded-full ${f.online ? 'bg-emerald-400 shadow-[0_0_10px_rgb(52_211_153)]' : 'bg-white/25'}`} />
              <span className="min-w-0 flex-1"><span className="block truncate font-cond text-xl font-bold uppercase tracking-wide">{f.name}</span><span className="font-cond text-xs font-bold uppercase tracking-wider text-white/50">{f.online ? 'Online' : 'Offline'}</span></span>
              <button disabled={!f.online || challenge.isPending} onClick={() => challenge.mutate(f.id)} className="plate is-on flex items-center gap-1.5 px-6 py-1.5 font-display text-lg uppercase disabled:opacity-40"><Swords className="h-4 w-4" /> Play</button>
              <button title="Remove friend" aria-label="Remove friend" onClick={() => remove.mutate(f.id)} className="grid h-9 w-9 place-items-center rounded text-white/60 transition hover:bg-destructive/15 hover:text-destructive"><UserMinus className="h-5 w-5" /></button>
            </li>
          ))}</ul>
        )}
      </PlatePanel>
    </>
  );
}
