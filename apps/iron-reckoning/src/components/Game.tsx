import { useEffect, useState } from 'react';
import { loginWithRedirect, logout } from 'zitejs/auth';
import { toast } from 'sonner';
import { audio } from '../game/audio';
import { enterFullscreen } from '../game/arena';
import { loadSettings, saveSettings, type Settings } from '../game/settings';
import { acceptInvite, closeRoom } from '../lib/multiplayer.functions';
import { useProfile } from './useProfile';
import { usePresence } from './usePresence';
import { MainMenu } from './MainMenu';
import { MatchSetup } from './MatchSetup';
import { Armory } from './Armory';
import { OptionsPanel } from './OptionsPanel';
import { Play } from './Play';
import { Friends } from './Friends';
import { Lobby, type NetMatch } from './Lobby';
import { Challenges } from './Challenges';
import { FullscreenButton } from './FullscreenButton';

type Phase = 'menu' | 'setup' | 'armory' | 'options' | 'friends' | 'lobby' | 'play';

export function Game({ user }: { user: { firstName?: string | null; email: string } | null }) {
  const [phase, setPhase] = useState<Phase>('menu');
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [matchKey, setMatchKey] = useState(0);
  const [room, setRoom] = useState<string | null>(null);
  const [net, setNet] = useState<NetMatch | null>(null);
  const prof = useProfile(!!user);
  const challenges = usePresence(!!user && phase !== 'play' && phase !== 'lobby');
  const setSettings = (s: Settings) => { setSettingsState(s); saveSettings(s); };
  useEffect(() => {
    const start = () => { void audio.resume().then(() => { if (phase !== 'play') audio.setMusic('menu'); }); };
    window.addEventListener('pointerdown', start, { once: true });
    return () => window.removeEventListener('pointerdown', start);
  }, [phase]);
  useEffect(() => { if (phase !== 'play' && audio.ctx) audio.setMusic('menu'); }, [phase]);
  // Emailed invite link: ?invite=CODE
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('invite'); if (!code) return;
    if (!user) { toast('Sign in to accept your invite', { action: { label: 'Sign in', onClick: () => loginWithRedirect() } }); return; }
    history.replaceState(null, '', location.pathname);
    acceptInvite({ data: { inviteCode: code } })
      .then(r => { toast.success(`You and ${r.friend} are now friends`); if (r.roomCode) { setRoom(r.roomCode); setPhase('lobby'); } else setPhase('friends'); })
      .catch(e => toast.error(e.message));
  }, [user]);

  const openRoom = (code: string) => { setRoom(code); setPhase('lobby'); };
  const leaveNet = () => { net?.link.close(); if (net) void closeRoom({ data: { roomCode: net.roomCode } }).catch(() => {}); setNet(null); setRoom(null); setPhase('friends'); };
  const auth = { user, signIn: () => loginWithRedirect(), signOut: () => logout() };
  const p = prof.profile;

  return <><FullscreenButton />{screen()}</>;
  function screen() {
  if (phase === 'play' && p && net) {
    const s = net.link.role === 'guest' ? { ...settings, mapId: net.settings.mapId, bots: net.settings.bots, fragLimit: net.settings.fragLimit, timeLimit: net.settings.timeLimit } : settings;
    return <Play key={matchKey} net={net} settings={s} profile={p} record={prof.record} onQuit={leaveNet} onRematch={leaveNet} />;
  }
  if (phase === 'play' && p)
    return <Play key={matchKey} settings={settings} setSettings={setSettings} profile={p} record={prof.record} onQuit={() => setPhase('menu')} onRematch={() => setMatchKey(k => k + 1)} />;
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      {phase === 'menu' && <MainMenu auth={auth} profile={p} loading={prof.loading} onRename={name => prof.act.mutate({ kind: 'rename', name })} go={x => setPhase(x)} />}
      {phase === 'setup' && <MatchSetup settings={settings} setSettings={setSettings} profile={p} onBack={() => setPhase('menu')} onEquip={w => prof.act.mutate({ kind: 'equip', weapon: w })} onStart={() => { enterFullscreen(); setMatchKey(k => k + 1); setPhase('play'); }} />}
      {phase === 'armory' && <Armory profile={p} act={prof.act} signedIn={!!user} onBack={() => setPhase('menu')} />}
      {phase === 'options' && <OptionsPanel settings={settings} setSettings={setSettings} onBack={() => setPhase('menu')} />}
      {phase === 'friends' && p && <Friends signedIn={!!user} signIn={auth.signIn} settings={settings} profile={p} onBack={() => setPhase('menu')} onRoom={openRoom} />}
      {phase === 'lobby' && room && p && <Lobby roomCode={room} me={{ name: p.callsign, hero: settings.hero }} onCancel={() => { setRoom(null); setPhase('friends'); }} onReady={m => { setNet(m); setMatchKey(k => k + 1); setPhase('play'); }} />}
      {challenges.list.length > 0 && <Challenges list={challenges.list} onAccept={c => { enterFullscreen(); challenges.dismiss(c); openRoom(c); }} onDecline={c => { challenges.dismiss(c); void closeRoom({ data: { roomCode: c } }).catch(() => {}); }} />}
    </div>
  );
  }
}
