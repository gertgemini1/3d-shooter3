import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Mail, Swords, UserMinus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { challengeFriend, inviteByEmail, listFriends, removeFriend } from '../lib/multiplayer.functions';
import type { Settings } from '../game/settings';
import type { Profile } from '../game/economy';

export const roomSettings = (s: Settings, p: Profile) => ({ mapId: s.mapId, bots: s.bots.slice(0, 10), fragLimit: s.fragLimit, timeLimit: s.timeLimit, hostHero: s.hero, hostName: p.callsign });
const emailSchema = z.email({ error: 'Enter a valid email address' });

interface Props { signedIn: boolean; signIn: () => void; settings: Settings; profile: Profile; onBack: () => void; onRoom: (roomCode: string) => void }

export function Friends({ signedIn, signIn, settings, profile, onBack, onRoom }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 text-foreground">
      <Button variant="ghost" onClick={onBack} className="mb-6"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>
      <h1 className="font-display text-5xl uppercase">Play with friends</h1>
      <p className="mt-2 text-muted-foreground">Invite someone by email or challenge a friend who's online. Matches use your current map, rules and bots from Deploy.</p>
      {signedIn ? <FriendsBody settings={settings} profile={profile} onRoom={onRoom} /> : (
        <div className="mt-8 rounded-lg border border-border bg-card p-6"><p className="mb-4">Sign in to add friends and play together.</p><Button onClick={signIn}>Sign in</Button></div>
      )}
    </div>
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
      <form onSubmit={send} className="mt-8 rounded-lg border border-border bg-card p-5">
        <label className="mb-2 flex items-center gap-2 text-sm font-semibold"><Mail className="h-4 w-4 text-primary" /> Invite by email</label>
        <div className="flex flex-col gap-2 sm:flex-row"><Input value={email} onChange={e => setEmail(e.target.value)} placeholder="friend@example.com" className="min-w-0" /><Button type="submit" disabled={invite.isPending}>{invite.isPending ? 'Sending…' : 'Send & wait'}</Button></div>
        {err && <p className="mt-1 text-sm text-destructive">{err}</p>}
        <p className="mt-2 text-xs text-muted-foreground">They get a link that adds you as friends and drops them into your match.</p>
      </form>
      <div className="mt-6 rounded-lg border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-3 text-sm font-semibold"><Users className="h-4 w-4 text-primary" /> Friends</div>
        {friends.isLoading ? <p className="p-5 text-sm text-muted-foreground">Loading…</p> : !friends.data?.length ? <p className="p-5 text-sm text-muted-foreground">No friends yet. Send an invite above.</p> : (
          <ul>{friends.data.map(f => (
            <li key={f.id} className="flex items-center gap-3 border-b border-border/60 px-5 py-3 last:border-0">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.online ? 'bg-emerald-400' : 'bg-muted-foreground/40'}`} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span><span className="text-xs text-muted-foreground">{f.online ? 'Online' : 'Offline'}</span></span>
              <Button size="sm" disabled={!f.online || challenge.isPending} onClick={() => challenge.mutate(f.id)}><Swords className="mr-1.5 h-4 w-4" /> Play</Button>
              <Button size="icon" variant="ghost" title="Remove friend" onClick={() => remove.mutate(f.id)}><UserMinus className="h-4 w-4" /></Button>
            </li>
          ))}</ul>
        )}
      </div>
    </>
  );
}
