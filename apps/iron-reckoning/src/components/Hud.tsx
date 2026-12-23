import { AnimatePresence, motion } from 'framer-motion';
import { Shield, Heart, Skull, Zap, Flame } from 'lucide-react';
import type { FeedItem, Hud, ScoreRow } from '../game/arena';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function HudView({ hud, feed, toasts }: { hud: Hud; feed: FeedItem[]; toasts: { id: number; text: string; tone: string }[] }) {
  const now = performance.now(); const hit = now - hud.hitAt < 140; const kill = now - hud.killAt < 450;
  const gap = 6 + Math.min(60, hud.spread * 520);
  return (
    <div className="hud-text pointer-events-none absolute inset-0 text-white">
      {hud.visor && <div className="absolute inset-0 bg-emerald-400/15 mix-blend-color" />}
      <WeaponBar hud={hud} />
      {hud.vehiclePrompt && <div className="hud-text absolute left-1/2 top-[58%] -translate-x-1/2 rounded bg-black/50 px-3 py-1 text-lg uppercase tracking-wide text-primary">{hud.vehiclePrompt}</div>}
      {hud.hurt > 0 && <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${120 + hud.hurt * 160}px rgba(170,0,0,${Math.min(0.75, hud.hurt)})` }} />}
      {hud.hurtDir !== null && hud.hurt > 0.05 && <div className="absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2" style={{ transform: `translate(-50%,-50%) rotate(${hud.hurtDir}rad)` }}><div className="mx-auto h-3 w-20 rounded-full bg-red-600/80 blur-[2px]" style={{ opacity: hud.hurt }} /></div>}
      {hud.scoped ? <Scope /> : !hud.dead && <Crosshair gap={gap} zoom={hud.zoom} />}
      {hit && <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl ${hud.head ? 'text-red-500' : 'text-white'}`}>✕</div>}
      {kill && <div className="absolute left-1/2 top-[58%] -translate-x-1/2 text-sm uppercase tracking-[0.3em] text-red-400">Eliminated</div>}
      {/* Top left: standings */}
      <div className="absolute left-4 top-4 space-y-1">
        <div className="font-display text-4xl leading-none">{hud.place}<span className="text-lg text-white/60">/{hud.players}</span></div>
        <div className="text-sm text-white/80">{hud.frags} frags · first to {hud.fragLimit}</div>
        {hud.leader && <div className="text-xs text-white/55">{hud.place === 1 ? 'Next' : 'Leader'}: {hud.leader} ({hud.leaderFrags})</div>}
        {hud.streak >= 3 && <div className="flex items-center gap-1 text-sm text-orange-400"><Flame className="h-4 w-4" /> {hud.streak} streak</div>}
      </div>
      <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded bg-black/40 px-4 py-1 font-display text-2xl tabular-nums">{fmt(hud.timeLeft)}</div>
      {/* Kill feed under the minimap */}
      <div className="absolute right-4 top-52 flex w-80 flex-col items-end gap-1 sm:top-60">
        {feed.map(f => (
          <div key={f.id} className={`flex max-w-full items-center gap-2 rounded px-2 py-0.5 text-sm ${f.you === 'killer' ? 'bg-primary/35' : f.you === 'victim' ? 'bg-red-900/60' : 'bg-black/45'}`}>
            {f.killer && <span className="truncate">{f.killer}</span>}<span className="shrink-0 text-xs text-white/60">[{f.weapon}{f.head ? ' ⦿' : ''}]</span><span className="truncate">{f.victim}</span>
          </div>
        ))}
      </div>
      {/* Centre messages */}
      <div className="absolute left-1/2 top-[28%] flex -translate-x-1/2 flex-col items-center gap-1">
        {toasts.map(t => <div key={t.id} className={`font-display text-2xl uppercase tracking-wider ${t.tone === 'good' ? 'text-primary' : t.tone === 'bad' ? 'text-red-400' : 'text-white'}`}>{t.text}</div>)}
      </div>
      {hud.countdown > 0 && <div className="absolute inset-0 flex items-center justify-center font-display text-9xl text-primary">{Math.ceil(hud.countdown)}</div>}
      {hud.dead > 0 && <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/30"><Skull className="h-12 w-12 text-red-500" /><div className="mt-2 font-display text-3xl uppercase">Fragged by {hud.killer}</div><div className="text-white/70">Respawning in {Math.ceil(hud.dead)}</div></div>}
      {/* Bottom left: vitals */}
      <div className="absolute bottom-5 left-5 flex items-end gap-5">
        <Vital icon={<Heart className="h-5 w-5 text-red-500" />} value={hud.hp} max={100} color="bg-red-500" over={hud.hp > 100} />
        <Vital icon={<Shield className="h-5 w-5 text-yellow-400" />} value={hud.armor} max={hud.armor > 150 ? 200 : 150} color="bg-yellow-400" />
        <div className="flex flex-col gap-1 pb-1 text-sm">
          {hud.quad > 0 && <span className="text-purple-400">QUAD {Math.ceil(hud.quad)}s</span>}
          {hud.haste > 0 && <span className="text-cyan-400">ADRENALINE {Math.ceil(hud.haste)}s</span>}
          {hud.dbl > 0 && <span className="text-orange-400">DOUBLE DAMAGE {Math.ceil(hud.dbl)}s</span>}
          {hud.invis > 0 && <span className="text-sky-300">INVISIBLE {Math.ceil(hud.invis)}s</span>}
          {hud.god && <span className="text-amber-300">GOD MODE</span>}
          {hud.speedMul > 1 && <span className="text-cyan-300">SPEED x{hud.speedMul.toFixed(2)}</span>}
          <span className={`flex items-center gap-1 text-xs ${hud.dash >= 1 ? 'text-white/80' : 'text-white/35'}`}><Zap className="h-3.5 w-3.5" /> Dash</span>
        </div>
      </div>
      {/* Bottom right: weapon */}
      <div className="absolute bottom-5 right-5 text-right">
        <div className="text-sm uppercase tracking-wider" style={{ color: hud.color }}>{hud.cls}</div>
        <div className="font-display text-2xl uppercase">{hud.weapon}</div>
        <div className="font-display text-5xl leading-none tabular-nums">{hud.mag}<span className="text-2xl text-white/55"> / {hud.reserve}</span></div>
        {hud.reload > 0 && <div className="ml-auto mt-1 h-1 w-40 bg-white/20"><div className="h-full bg-primary" style={{ width: `${hud.reload * 100}%` }} /></div>}
        {hud.mag === 0 && hud.reload === 0 && <div className="text-sm text-red-400">{hud.reserve > 0 ? 'Press R to reload' : 'Out of ammo, find an ammo box'}</div>}
      </div>
    </div>
  );
}
function Vital({ icon, value, max, color, over }: { icon: React.ReactNode; value: number; max: number; color: string; over?: boolean }) {
  return (
    <div className="w-28 sm:w-36">
      <div className="flex items-center gap-2">{icon}<span className={`font-display text-4xl tabular-nums ${over ? 'text-sky-300' : ''}`}>{value}</span></div>
      <div className="mt-1 h-1.5 bg-white/15"><div className={`h-full ${over ? 'bg-sky-400' : color} transition-all`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>
    </div>
  );
}
function Crosshair({ gap, zoom }: { gap: number; zoom: boolean }) {
  const line = 'absolute bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]'; const g = zoom ? gap * 0.6 : gap;
  return (
    <div className="absolute left-1/2 top-1/2 h-0 w-0">
      <div className={`${line} h-0.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full`} />
      <div className={`${line} h-0.5 w-2.5`} style={{ left: g, top: -1 }} /><div className={`${line} h-0.5 w-2.5`} style={{ right: g, top: -1 }} />
      <div className={`${line} h-2.5 w-0.5`} style={{ top: g, left: -1 }} /><div className={`${line} h-2.5 w-0.5`} style={{ bottom: g, left: -1 }} />
    </div>
  );
}
function Scope() {
  return (
    <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 0, transparent 34vmin, rgba(0,0,0,0.6) 35vmin, #000 36vmin)' }}>
      <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-black/80" /><div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-black/80" />
      <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
      {[1, 2, 3, 4].map(i => <div key={i} className="absolute left-1/2 h-px w-4 -translate-x-1/2 bg-black/80" style={{ top: `calc(50% + ${i * 4}vmin)` }} />)}
    </div>
  );
}
export function Scoreboard({ rows }: { rows: ScoreRow[] }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 w-[min(560px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-white/10 bg-black/80 p-4 text-white backdrop-blur">
      <div className="mb-2 grid grid-cols-[2rem_1fr_4rem_4rem] text-xs uppercase tracking-wider text-white/50"><span>#</span><span>Player</span><span className="text-right">Frags</span><span className="text-right">Deaths</span></div>
      {rows.map((r, i) => (
        <div key={i} className={`grid grid-cols-[2rem_1fr_4rem_4rem] items-center rounded px-1 py-1 ${r.you ? 'bg-primary/25' : ''}`}>
          <span className="font-display">{i + 1}</span><span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} /><span className="truncate">{r.name}</span></span>
          <span className="text-right font-display text-lg">{r.frags}</span><span className="text-right text-white/60">{r.deaths}</span>
        </div>
      ))}
    </div>
  );
}

/** Picture of each collected weapon with its shots left; the selected one in colour, the rest greyed out. Face portrait in the middle. */
function WeaponBar({ hud }: { hud: Hud }) {
  const low = hud.hp < 35;
  return (
    <div className="absolute bottom-3 left-1/2 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2 sm:max-w-[min(56vw,900px)]">
      {hud.face && (
        <div className={`h-16 w-16 overflow-hidden rounded-md border-2 bg-black/60 ${low ? 'border-red-500' : hud.god ? 'border-amber-300' : 'border-white/30'} ${hud.invis > 0 ? 'opacity-50' : ''}`}>
          <img src={hud.face} alt="" className={`h-full w-full object-cover ${low ? 'sepia saturate-[4] hue-rotate-[-30deg]' : ''}`} />
        </div>
      )}
      {hud.vehicle ? <VehiclePanel v={hud.vehicle} /> : <Carousel hud={hud} />}
    </div>
  );
}

/** Four weapons in view at a time; cycling rotates them through a shallow arc, the active one front and centre. */
function Carousel({ hud }: { hud: Hud }) {
  const n = hud.slots.length; const cur = Math.max(0, hud.slots.findIndex(s => s.active)); const show = Math.min(4, n);
  const offs = n <= 4 ? hud.slots.map((_, i) => i - cur) : [-1, 0, 1, 2];
  return (
    <div className="relative h-16 w-[19rem] [perspective:700px]">
      <AnimatePresence initial={false}>
        {offs.slice(0, show).map(o => {
          const i = (cur + o + n) % n; const s = hud.slots[i]; const on = o === 0;
          return (
            <motion.div key={s.id} className="absolute left-1/2 top-0 w-20 text-center" style={{ marginLeft: -40 }}
              initial={{ opacity: 0, x: (o > 0 ? 1 : -1) * 190, rotateY: o > 0 ? -60 : 60, scale: 0.6 }}
              animate={{ opacity: on ? 1 : 0.55 - Math.abs(o) * 0.1, x: o * 74, rotateY: o * -28, scale: on ? 1.15 : 0.8, zIndex: 10 - Math.abs(o) }}
              exit={{ opacity: 0, x: (o > 0 ? 1 : -1) * 190, rotateY: o > 0 ? -60 : 60, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
              {s.thumb ? <img src={s.thumb} alt={s.name} className={`h-10 w-full object-contain drop-shadow-[0_3px_4px_rgba(0,0,0,.9)] ${on ? '' : 'grayscale'}`} /> : <div className="h-10" />}
              <div className={`hud-text text-xs tabular-nums ${on ? 'text-white' : 'text-white/60'}`}>{hud.infAmmo ? '∞' : s.mag + s.reserve}</div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function VehiclePanel({ v }: { v: NonNullable<Hud['vehicle']> }) {
  const pct = v.hp / v.max;
  return (
    <div className="w-80 rounded-md border border-white/15 bg-black/55 px-4 py-2 text-white backdrop-blur">
      <div className="flex items-baseline justify-between gap-2"><span className="hud-text text-xl uppercase">{v.name}</span><span className="font-mono text-xs text-white/60">{v.speed} km/h{v.alt !== null ? ` · ${v.alt} m` : ''}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10"><div className={`h-full ${pct < 0.3 ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${pct * 100}%` }} /></div>
      <div className="mt-2 flex flex-wrap gap-1">{v.weapons.map((w, i) => <span key={w} className={`rounded px-1.5 py-0.5 font-cond text-xs font-bold uppercase ${i === v.idx ? 'bg-primary text-primary-foreground' : 'bg-white/10 text-white/60'}`}>{w}</span>)}</div>
      <div className="mt-1 font-cond text-[11px] uppercase tracking-wider text-white/45">X / wheel: weapon · V: get out</div>
    </div>
  );
}
