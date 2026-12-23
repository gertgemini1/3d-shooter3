import { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, Upload, Undo2, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@project/components/ui/switch';
import { bakeEnabled, offlineReady, setBake } from '../game/install';
import { audio, SFX_GROUPS, SFX_LABELS, TRACKS, type SfxName } from '../game/audio';

export function MusicPanel() {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(id); }, []);
  const idx = Math.max(0, TRACKS.findIndex(t => t.file === (audio.nowFile || audio.menuTrack)));
  const go = (d: number) => void audio.playTrack(TRACKS[(idx + d + TRACKS.length) % TRACKS.length].file);
  const playing = !audio.paused;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <IconBtn label="Previous" onClick={() => go(-1)}><SkipBack className="h-5 w-5" /></IconBtn>
        <IconBtn label={playing ? 'Pause' : 'Play'} big onClick={() => (audio.el?.src ? audio.togglePause() : go(0))}>{playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}</IconBtn>
        <IconBtn label="Next" onClick={() => go(1)}><SkipForward className="h-5 w-5" /></IconBtn>
        <div className="min-w-0"><div className="font-cond text-xs uppercase tracking-widest text-white/50">Now playing</div><div className="truncate font-display text-2xl uppercase">{TRACKS[idx].title}</div></div>
      </div>
      <ol className="grid gap-1 sm:grid-cols-2">
        {TRACKS.map((t, i) => (
          <li key={t.file}>
            <button onClick={() => void audio.playTrack(t.file)} className={`flex w-full items-center gap-3 rounded px-3 py-1.5 text-left font-cond font-semibold transition-colors hover:bg-white/10 ${i === idx ? 'bg-primary/20 text-primary' : 'text-white/80'}`}>
              <span className="w-5 text-right text-xs text-white/40">{i + 1}</span><span className="truncate">{t.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="font-cond text-xs uppercase tracking-[0.15em] text-white/45">The track you pick becomes the main menu theme · all music by Carl Gardiner</p>
    </div>
  );
}

const IconBtn = ({ label, onClick, big, children }: { label: string; onClick: () => void; big?: boolean; children: React.ReactNode }) => (
  <button aria-label={label} title={label} onClick={onClick} className={`plate flex shrink-0 items-center justify-center ${big ? 'h-14 w-14' : 'h-11 w-11'}`}>{children}</button>
);

export function SoundsPanel() {
  const [, tick] = useState(0); const refresh = () => tick(n => n + 1);
  useEffect(() => { void audio.init().then(refresh); }, []);
  return (
    <div className="space-y-6">
    <BakeToggle />
    <div className="grid gap-6 md:grid-cols-2">
      {SFX_GROUPS.map(g => (
        <div key={g.id}>
          <div className="mb-2 font-cond text-sm font-bold uppercase tracking-widest text-primary">{g.label}</div>
          <div className="space-y-1.5">{g.items.map(k => <SoundRow key={k} k={k} onChange={refresh} />)}</div>
        </div>
      ))}
    </div>
    </div>
  );
}

function BakeToggle() {
  const [on, setOn] = useState(false); const [ready, setReady] = useState(false);
  useEffect(() => { setOn(bakeEnabled()); void offlineReady().then(setReady); }, []);
  const toggle = async (v: boolean) => {
    setBake(v); setOn(v);
    if (v) { const n = await audio.bakeAll(); if (n) toast.success(`${n} custom sound${n > 1 ? 's' : ''} saved into your offline game`); }
  };
  return (
    <label className="flex items-start gap-3 rounded bg-black/30 p-3">
      <Switch checked={on} onCheckedChange={v => void toggle(v)} disabled={!ready} className="mt-0.5" />
      <span className="min-w-0">
        <span className="block font-cond font-bold uppercase tracking-wider">Save my sounds into the offline game</span>
        <span className="block font-cond text-sm text-white/60">{ready ? 'Sounds you upload automatically replace the standard files in your saved copy. Restoring a sound puts the original back.' : 'Download the game for offline play (Install section below) to use this.'}</span>
      </span>
    </label>
  );
}

function SoundRow({ k, onChange }: { k: SfxName; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null); const muted = audio.muted.has(k); const custom = audio.custom.get(k);
  const pick = async (f?: File) => {
    if (!f) return;
    try { await audio.replace(k, f); toast.success(`${SFX_LABELS[k]} replaced`); onChange(); } catch { toast.error("That file couldn't be played. Try an MP3, WAV or OGG."); }
  };
  return (
    <div className={`flex items-center gap-2 rounded bg-black/30 px-2 py-1.5 ${muted ? 'opacity-50' : ''}`}>
      <button aria-label="Preview" title="Preview" onClick={() => audio.preview(k)} className="text-white/70 hover:text-primary"><Play className="h-4 w-4" /></button>
      <div className="min-w-0 flex-1"><div className="truncate font-cond font-semibold">{SFX_LABELS[k]}</div>{custom && <div className="truncate text-[11px] text-primary/80">Custom: {custom}</div>}</div>
      <input ref={input} type="file" accept="audio/*" className="hidden" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      <button aria-label="Replace" title="Replace with your own file" onClick={() => input.current?.click()} className="text-white/60 hover:text-white"><Upload className="h-4 w-4" /></button>
      {custom && <button aria-label="Restore original" title="Restore original" onClick={() => void audio.restore(k).then(onChange)} className="text-white/60 hover:text-white"><Undo2 className="h-4 w-4" /></button>}
      <button aria-label={muted ? 'Unmute' : 'Mute'} title={muted ? 'Unmute' : 'Mute'} onClick={() => { audio.setMuted(k, !muted); onChange(); }} className={muted ? 'text-destructive' : 'text-white/60 hover:text-white'}>{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
    </div>
  );
}
