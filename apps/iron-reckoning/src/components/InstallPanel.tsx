import { useEffect, useState } from 'react';
import { Download, HardDriveDownload, Trash2, Check } from 'lucide-react';
import { canPrompt, clearOffline, downloadOffline, isInstalled, offlineStatus, onInstallChange, platformHint, promptInstall } from '../game/install';

/** Forged steel shield, molten arrow plunging into an anvil tray: the install emblem. */
export function InstallIcon({ className = 'h-24 w-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 128 128" className={className} aria-hidden>
      <defs>
        <linearGradient id="ii-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e9ecef" /><stop offset=".45" stopColor="#6b6f75" /><stop offset=".55" stopColor="#3b3d41" /><stop offset="1" stopColor="#a9aeb4" /></linearGradient>
        <linearGradient id="ii-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7a4a2a" /><stop offset=".5" stopColor="#2a1a10" /><stop offset="1" stopColor="#8a5530" /></linearGradient>
        <linearGradient id="ii-molten" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3b0" /><stop offset=".35" stopColor="#ffb020" /><stop offset=".75" stopColor="#ff5a00" /><stop offset="1" stopColor="#b31d00" /></linearGradient>
        <radialGradient id="ii-glow"><stop offset="0" stopColor="#ff9a2a" stopOpacity=".9" /><stop offset="1" stopColor="#ff3c00" stopOpacity="0" /></radialGradient>
        <radialGradient id="ii-rivet" cx=".35" cy=".3"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#9a948c" /><stop offset="1" stopColor="#2a1c12" /></radialGradient>
        <pattern id="ii-rust" patternUnits="userSpaceOnUse" width="128" height="128"><image href="/assets/tex/rusty_metal_04_diff.jpg" width="128" height="128" /></pattern>
        <filter id="ii-blur"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <circle cx="64" cy="70" r="56" fill="url(#ii-glow)" opacity=".6" />
      <path d="M64 6 L112 20 L108 70 Q100 104 64 122 Q28 104 20 70 L16 20Z" fill="#0b0705" transform="translate(2 4)" />
      <path d="M64 6 L112 20 L108 70 Q100 104 64 122 Q28 104 20 70 L16 20Z" fill="url(#ii-rim)" />
      <path d="M64 13 L105 25 L101 69 Q94 99 64 114 Q34 99 27 69 L23 25Z" fill="url(#ii-steel)" />
      <path d="M64 13 L105 25 L101 69 Q94 99 64 114 Q34 99 27 69 L23 25Z" fill="url(#ii-rust)" opacity=".5" style={{ mixBlendMode: 'multiply' }} />
      <path d="M30 28 L64 18 L98 28" fill="none" stroke="#fff" strokeWidth="1.2" opacity=".55" />
      {[[30, 30], [98, 30], [32, 66], [96, 66], [64, 104]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.4" fill="url(#ii-rivet)" stroke="#120b06" strokeWidth=".8" />)}
      <path d="M44 48 l6 4 M80 40 l5 -3 M72 92 l4 3" stroke="#1a100a" strokeWidth="1.2" opacity=".7" />
      <rect x="38" y="82" width="52" height="14" rx="3" fill="#1a1410" stroke="#5a5550" strokeWidth="1.5" />
      <rect x="42" y="86" width="44" height="6" rx="1.5" fill="url(#ii-molten)" className="ir-flicker" />
      <path d="M57 22 H71 V56 H84 L64 80 L44 56 H57Z" fill="#ff6a00" filter="url(#ii-blur)" opacity=".9" className="ir-flicker" />
      <path d="M57 22 H71 V56 H84 L64 80 L44 56 H57Z" fill="url(#ii-molten)" stroke="#3a1505" strokeWidth="2" strokeLinejoin="round" />
      <path d="M60 25 V58" stroke="#fffbe0" strokeWidth="1.6" opacity=".8" strokeLinecap="round" />
      {[[50, 20, 1.4], [82, 16, 1.1], [90, 50, 1.5], [38, 44, 1], [74, 10, 1]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#ffc861" className="ir-flicker" />)}
    </svg>
  );
}

export function InstallPanel() {
  const [, tick] = useState(0); const [installed, setInstalled] = useState(false); const [hint, setHint] = useState('');
  useEffect(() => { setInstalled(isInstalled()); setHint(platformHint()); return onInstallChange(() => tick(n => n + 1)); }, []);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-5">
        <InstallIcon className="h-24 w-24 shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,.7)]" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-cond text-sm font-semibold text-white/75">Add Iron Reckoning to your phone, tablet or computer so it opens like a normal game, full-screen.</p>
          {installed ? <p className="stencil inline-block text-xs">Installed · running as an app</p> : canPrompt() ? (
            <button onClick={() => void promptInstall()} className="plate flex items-center gap-2 px-5 py-2 font-display text-xl uppercase"><Download className="h-5 w-5" /> Install game</button>
          ) : <p className="font-cond text-sm text-primary">{hint}</p>}
        </div>
      </div>
      <OfflineSection />
    </div>
  );
}

function OfflineSection() {
  const [st, setSt] = useState<{ supported: boolean; done: number; total: number; bytes: number } | null>(null);
  const [prog, setProg] = useState<number | null>(null); const [err, setErr] = useState('');
  const refresh = () => offlineStatus().then(setSt).catch(() => setSt(null));
  useEffect(() => { void refresh(); }, []);
  if (!st) return null;
  if (!st.supported) return <p className="font-cond text-sm text-white/50">This browser can't store the game for offline play.</p>;
  const ready = st.done === st.total; const mb = Math.round(st.bytes / 1048576);
  const run = async () => { setErr(''); setProg(0); try { await downloadOffline((l, t) => setProg(l / t)); } catch (e) { setErr((e as Error).message); } setProg(null); void refresh(); };
  return (
    <div className="space-y-3 border-t border-white/10 pt-4">
      <div className="flex items-center gap-2 font-display text-xl uppercase"><HardDriveDownload className="h-5 w-5 text-primary" /> Offline installer</div>
      <p className="font-cond text-sm text-white/65">Saves every map, model, sound and song ({mb} MB) to this device so you can play solo against bots with no signal. Online play with friends still needs a connection.</p>
      {prog !== null ? (
        <div><div className="h-3 overflow-hidden rounded bg-black/60"><div className="h-full bg-gradient-to-r from-orange-600 to-yellow-400 transition-all" style={{ width: `${prog * 100}%` }} /></div><p className="mt-1 font-cond text-xs text-white/60">Downloading… {Math.round(prog * 100)}%</p></div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {ready ? <span className="stencil flex items-center gap-1 text-xs"><Check className="h-3 w-3" /> Ready for offline play</span> : (
            <button onClick={() => void run()} className="plate px-5 py-2 font-display text-lg uppercase">{st.done ? `Finish download (${st.done}/${st.total})` : 'Download for offline'}</button>
          )}
          {st.done > 0 && <button onClick={() => void clearOffline().then(refresh)} className="flex items-center gap-1 font-cond text-sm text-white/50 hover:text-white"><Trash2 className="h-4 w-4" /> Remove offline files</button>}
        </div>
      )}
      {err && <p className="font-cond text-sm text-destructive">{err}</p>}
    </div>
  );
}
