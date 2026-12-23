import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { Slider } from '@project/components/ui/slider';
import { audio, CATEGORIES } from '../game/audio';
import type { Settings } from '../game/settings';
import type { Quality } from '../game/arena';
import { InstallPanel } from './InstallPanel';
import { MusicPanel, SoundsPanel } from './SoundPanels';

const BG = 'https://images.fillout.com/963798/7g7bfjsdf3/generated-images/9ezLfYsei9mrCVF9KVzTec/img_6m6WyGHkGNSCdZKX.jpg';
const QUALITY: { id: Quality; label: string; hint: string }[] = [
  { id: 'ultra', label: 'Ultra', hint: 'Ambient occlusion, 4K shadows, MSAA' }, { id: 'high', label: 'High', hint: 'MSAA, 2K shadows, bloom' },
  { id: 'medium', label: 'Medium', hint: 'SMAA, native resolution' }, { id: 'low', label: 'Low', hint: 'For laptops and older GPUs' },
];
export const CONTROLS: [string, string][] = [
  ['`', 'Cheat menu'], ['F3', 'FPS counter'],
  ['W A S D', 'Move'], ['Mouse', 'Aim'], ['Left click', 'Fire'], ['Middle click', 'Zoom / scope'], ['Wheel · 1–6', 'Switch weapon'], ['Left Shift', 'Sprint'],
  ['Space · Right click', 'Jump (again in mid-air to double jump)'], ['Q', 'Dash'], ['F', 'Kick (dazes a close enemy for 3s)'], ['E', 'Execution (close to an enemy)'], ['R', 'Reload'], ['Tab', 'Scoreboard'], ['Esc', 'Pause'],
  ['V', 'Enter / leave a vehicle'],
  ['X', 'Vehicle: next weapon'],
];

export function OptionsPanel({ settings, setSettings, onBack, backLabel = 'Menu' }: { settings: Settings; setSettings: (s: Settings) => void; onBack?: () => void; backLabel?: string }) {
  const [vol, setVol] = useState({ ...audio.volumes }); const s = settings;
  return (
    <div className="relative min-h-screen overflow-hidden">
      <img src={BG} alt="" className="fixed inset-0 h-full w-full object-cover object-[70%_center] blur-[2px]" />
      <svg className="absolute h-0 w-0" aria-hidden><filter id="distress"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" /></filter></svg>
      <div className="fixed inset-0 bg-black/70" /><div className="grain fixed inset-0" />
      <div className="relative z-10 mx-auto max-w-5xl px-4 py-8 sm:px-8">
        {onBack && (
          <header className="mb-8 flex flex-wrap items-center gap-6">
            <button onClick={onBack} className="plate flex items-center gap-2 px-6 py-2 font-display text-xl uppercase tracking-wide"><ArrowLeft className="h-5 w-5" /> {backLabel}</button>
            <h1 className="distress title-ink font-display text-5xl uppercase sm:text-6xl">Options</h1>
          </header>
        )}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="grid gap-8 md:grid-cols-2">
          <Panel title="Graphics">
            <div className="grid grid-cols-2 gap-3">{QUALITY.map(q => (
              <button key={q.id} onClick={() => setSettings({ ...s, quality: q.id })} className={`plate group px-4 py-3 text-left ${s.quality === q.id ? 'is-on' : ''}`}>
                <div className="distress font-display text-xl uppercase leading-none">{q.label}</div><div className="hint mt-1 font-cond text-xs font-semibold text-white/60">{q.hint}</div>
              </button>
            ))}</div>
            <Row label="Field of view" value={`${s.fov}°`}><Slider min={60} max={100} step={1} value={[s.fov]} onValueChange={([v]) => setSettings({ ...s, fov: v })} /></Row>
            <Row label="Mouse sensitivity" value={(s.sens * 1000).toFixed(1)}><Slider min={0.6} max={6} step={0.1} value={[s.sens * 1000]} onValueChange={([v]) => setSettings({ ...s, sens: v / 1000 })} /></Row>
            <Row label="Bot speed" value={`${Math.round((s.botSpeed ?? 1) * 100)}%`}><Slider min={0.5} max={2} step={0.05} value={[s.botSpeed ?? 1]} onValueChange={([v]) => setSettings({ ...s, botSpeed: v })} /></Row>
            <p className="font-cond text-xs uppercase tracking-[0.15em] text-white/50">Graphics changes apply from the next match</p>
          </Panel>
          <Panel title="Audio">
            {CATEGORIES.map(c => (
              <Row key={c.id} label={c.label} value={`${Math.round(vol[c.id] * 100)}%`}><Slider min={0} max={1} step={0.05} value={[vol[c.id]]} onValueChange={([v]) => { audio.setVolume(c.id, v); setVol({ ...audio.volumes }); }} /></Row>
            ))}
          </Panel>
          <Panel title="Music" wide><MusicPanel /></Panel>
          <Panel title="Sounds" wide><SoundsPanel /></Panel>
          <Panel title="Install" wide><InstallPanel /></Panel>
          <Panel title="Controls" wide>
            <div className="grid gap-x-10 gap-y-2.5 sm:grid-cols-2">{CONTROLS.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4"><span className="stencil shrink-0 text-xs">{k}</span><span className="text-right font-cond text-sm font-semibold text-white/75">{v}</span></div>
            ))}</div>
          </Panel>
        </motion.div>
      </div>
    </div>
  );
}

function Panel({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className={`plate static space-y-5 ${wide ? 'md:col-span-2' : ''}`}>
      <span className="bolt-b left-2" /><span className="bolt-b right-2" />
      <h2 className="distress font-display text-3xl uppercase leading-none tracking-wide">{title}</h2>
      <div className="scratch-rule" />
      {children}
    </section>
  );
}
const Row = ({ label, value, children }: { label: string; value: string; children: React.ReactNode }) => (
  <div><div className="mb-2 flex justify-between font-cond text-sm font-bold uppercase tracking-wider"><span className="text-white/85">{label}</span><span className="text-primary">{value}</span></div>{children}</div>
);
