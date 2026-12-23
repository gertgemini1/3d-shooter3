import { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, LogIn, LogOut, Settings2, Swords, Trophy, Warehouse, Pencil, Check } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import type { Profile } from '../game/economy';
import { WEAPON_COUNT } from '../game/weapons';
import { Embers } from './Embers';

interface Props {
  auth: { user: { firstName?: string | null; email: string } | null; signIn: () => void; signOut: () => void };
  profile: Profile | null; loading: boolean; onRename: (n: string) => void; go: (p: 'setup' | 'armory' | 'options' | 'friends') => void;
}

export function MainMenu({ auth, profile, loading, onRename, go }: Props) {
  return (
    <div className="relative min-h-screen">
      <img src="https://images.fillout.com/963798/7g7bfjsdf3/generated-images/9ezLfYsei9mrCVF9KVzTec/img_6m6WyGHkGNSCdZKX.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_center]" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/30 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
      <div className="grain absolute inset-0" />
      <Embers />
      <div className="relative z-10 flex min-h-screen flex-col justify-between gap-10 px-6 py-8 sm:px-12 lg:px-20">
        <header className="flex flex-wrap items-center justify-end gap-4">
          <AccountChip auth={auth} />
        </header>
        <motion.main initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} className="max-w-xl">
          <Title />
          <nav className="relative mt-10 flex max-w-sm flex-col gap-4 px-3 py-2">
            <span className="post left-6" /><span className="post right-6" />
            <MenuButton primary icon={<Swords className="h-5 w-5" />} label="Deploy" hint="Pick a map and set up the bots" onClick={() => go('setup')} disabled={!profile} />
            <MenuButton icon={<Users className="h-5 w-5" />} label="Play with friends" hint="Invite by email, see who's online" onClick={() => go('friends')} disabled={!profile} />
            <MenuButton icon={<Warehouse className="h-5 w-5" />} label="Armory" hint={profile ? `${profile.owned.length} of ${WEAPON_COUNT} weapons unlocked` : 'Loading…'} onClick={() => go('armory')} disabled={!profile} />
            <MenuButton icon={<Settings2 className="h-5 w-5" />} label="Options" hint="Graphics, mouse, audio, controls" onClick={() => go('options')} />
          </nav>
        </motion.main>
        <footer className="flex flex-wrap items-end justify-between gap-6">
          {profile ? <ProfileCard profile={profile} onRename={onRename} guest={!auth.user} /> : <div className="text-white/50">{loading ? 'Loading your service record…' : ''}</div>}
          <p className="credit-ink text-xl tracking-wide sm:text-2xl">Game and Music created by Carl Gardiner Dec 2026</p>
        </footer>
      </div>
    </div>
  );
}

function MenuButton({ icon, label, hint, onClick, primary, disabled }: { icon: React.ReactNode; label: string; hint: string; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className={`plate group flex items-center gap-4 px-7 py-3.5 text-left disabled:opacity-50`} data-primary={primary || undefined}>
      <span className="ico text-white/70">{icon}</span>
      <span className="min-w-0 flex-1"><span className="distress block font-display text-3xl leading-none tracking-wide">{label}</span><span className="hint mt-1 block font-cond text-sm font-semibold text-white/60">{hint}</span></span>
      <span className="font-display text-2xl transition-transform group-hover:translate-x-1">→</span>
    </button>
  );
}

function AccountChip({ auth }: { auth: Props['auth'] }) {
  if (!auth.user) return <Button onClick={auth.signIn} variant="outline" className="border-white/20 bg-black/40 text-white"><LogIn className="mr-2 h-4 w-4" /> Sign in to save progress</Button>;
  return (
    <div className="flex items-center gap-3 rounded-md border border-white/15 bg-black/40 px-3 py-2 text-sm text-white backdrop-blur">
      <span className="max-w-[12rem] truncate">{auth.user.email}</span>
      <Button size="sm" variant="ghost" onClick={auth.signOut} className="text-white/70"><LogOut className="h-4 w-4" /></Button>
    </div>
  );
}

function ProfileCard({ profile, onRename, guest }: { profile: Profile; onRename: (n: string) => void; guest: boolean }) {
  const [edit, setEdit] = useState(false); const [name, setName] = useState(profile.callsign);
  const kd = profile.deaths ? (profile.frags / profile.deaths).toFixed(2) : profile.frags.toFixed(2);
  return (
    <div className="plate min-w-0 max-w-full px-7 py-4">
      <div className="flex items-center gap-2">
        {edit ? (
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (name.trim().length >= 2) { onRename(name.trim()); setEdit(false); } }}>
            <Input value={name} onChange={e => setName(e.target.value)} maxLength={20} className="h-8 w-40 bg-black/50" autoFocus />
            <Button size="sm" type="submit"><Check className="h-4 w-4" /></Button>
          </form>
        ) : (
          <><span className="font-display text-2xl uppercase">{profile.callsign}</span><button aria-label="Rename" onClick={() => setEdit(true)} className="text-white/50 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button></>
        )}
        {guest && <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-white/60">Guest · saved on this device</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
        <Stat label="Credits" value={profile.credits.toLocaleString()} accent />
        <Stat label="Wins" value={`${profile.wins}/${profile.matches}`} />
        <Stat label="Frags" value={profile.frags.toLocaleString()} />
        <Stat label="K/D" value={kd} />
        <Stat label="Best streak" value={String(profile.bestStreak)} icon />
      </div>
    </div>
  );
}
const Stat = ({ label, value, accent, icon }: { label: string; value: string; accent?: boolean; icon?: boolean }) => (
  <div><div className="text-[11px] uppercase tracking-wider text-white/45">{label}</div><div className={`flex items-center gap-1 font-display text-xl ${accent ? 'text-primary' : ''}`}>{icon && <Trophy className="h-4 w-4 text-yellow-400" />}{value}</div></div>
);

/** Brushed-steel IRON over a forge-hot RECKONING, split by a blade line with a riveted emblem. */
function Title() {
  return (
    <h1 className="select-none uppercase leading-[0.85]" aria-label="Iron Reckoning">
      <span className="title-iron block text-[5.5rem] tracking-[0.06em] sm:text-[9rem]">Iron</span>
      <span className="my-2 flex items-center gap-3" aria-hidden>
        <span className="h-[3px] flex-1 bg-gradient-to-r from-transparent via-orange-500/80 to-orange-300" />
        <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_0_8px_rgba(255,140,40,.6)]"><path d="M20 2 L38 20 L20 38 L2 20Z" fill="#1b1714" stroke="#f59e0b" strokeWidth="2" /><path d="M20 9 L31 20 L20 31 L9 20Z" fill="none" stroke="#fcd34d" strokeWidth="1.2" /><path d="M20 12v16M12 20h16" stroke="#fde68a" strokeWidth="2" /><circle cx="20" cy="20" r="3" fill="#ef4444" /></svg>
        <span className="h-[3px] flex-1 bg-gradient-to-l from-transparent via-orange-500/80 to-orange-300" />
      </span>
      <span className="title-reck block text-[3.1rem] tracking-[0.08em] sm:text-[5.2rem]">Reckoning</span>
    </h1>
  );
}
