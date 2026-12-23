import { Dices, Plus, Trash2, Users, Swords, Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { MAPS } from '../game/maps';
import { HEROES } from '../game/characters';
import { SKILLS, type Profile } from '../game/economy';
import { RankBadge } from './RankBadge';
import { WEAPONS } from '../game/weapons';
import { MAX_PLAYERS, randomBot, type Settings } from '../game/settings';
import type { BotConfig } from '../game/arena';
import { MapThumb } from './MapThumb';
import { useSourceChoice } from './SourceChoice';
import { FIELD, Label, PlatePanel, Scene, SceneHeader } from './Scene';

interface Props { settings: Settings; setSettings: (s: Settings) => void; profile: Profile | null; onBack: () => void; onStart: () => void; onEquip: (w: number) => void }


export function MatchSetup({ settings, setSettings, profile, onBack, onStart: start, onEquip }: Props) {
  const { begin: onStart, dialog } = useSourceChoice(start);
  const s = settings; const up = (p: Partial<Settings>) => setSettings({ ...s, ...p });
  const setBot = (i: number, p: Partial<BotConfig>) => up({ bots: s.bots.map((b, j) => (j === i ? { ...b, ...p } : b)) });
  const addBot = () => s.bots.length < MAX_PLAYERS - 1 && up({ bots: [...s.bots, randomBot(s.bots.map(b => b.name), s.bots.at(-1)?.skill ?? 1)] });
  const fill = () => { const bots = [...s.bots]; while (bots.length < MAX_PLAYERS - 1) bots.push(randomBot(bots.map(b => b.name), bots.at(-1)?.skill ?? 1)); up({ bots }); };
  const map = MAPS.find(m => m.id === s.mapId) ?? MAPS[0];
  return (
    <Scene>
      {dialog}
      <SceneHeader title="Deploy" onBack={onBack} right={<button onClick={onStart} className="plate is-on flex items-center gap-3 px-8 py-3 font-display text-2xl uppercase tracking-wide"><Swords className="h-6 w-6" /> Start match</button>} />
      <PlatePanel title="Battlefield" icon={<MapIcon className="h-6 w-6 text-primary" />}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {MAPS.map(m => (
            <button key={m.id} onClick={() => up({ mapId: m.id })} className={`group relative aspect-[16/10] overflow-hidden rounded border-[3px] text-left shadow-[0_6px_14px_rgba(0,0,0,.7)] transition ${m.id === s.mapId ? 'border-primary ring-2 ring-black/80' : 'border-black/80 opacity-75 hover:opacity-100'}`}>
              <MapThumb id={m.id} className="transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
              {m.id === s.mapId && <span className="stencil absolute right-2 top-2 text-[10px]">Selected</span>}
              <div className="absolute bottom-0 p-2.5"><div className="distress font-display text-xl uppercase leading-tight text-white">{m.name}</div><div className="font-cond text-xs font-bold uppercase tracking-wider text-white/60">{m.indoor ? 'Indoor' : 'Outdoor'} · {m.size}m</div></div>
            </button>
          ))}
        </div>
        <p className="font-cond text-base font-semibold text-white/75"><span className="stencil mr-2 text-xs">{map.name}</span>{map.sub}</p>
      </PlatePanel>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <PlatePanel title={`Combatants · ${s.bots.length + 1}/${MAX_PLAYERS}`} icon={<Users className="h-6 w-6 text-primary" />} action={
          <div className="flex gap-3">
            <button className="plate px-6 py-1.5 font-display text-lg uppercase disabled:opacity-40" onClick={fill} disabled={s.bots.length >= MAX_PLAYERS - 1}>Fill to 12</button>
            <button className="plate is-on flex items-center gap-1 px-6 py-1.5 font-display text-lg uppercase disabled:opacity-40" onClick={addBot} disabled={s.bots.length >= MAX_PLAYERS - 1}><Plus className="h-4 w-4" /> Add bot</button>
          </div>}>
          <div className="space-y-2.5">
            {s.bots.length === 0 && <div className="rounded border-2 border-dashed border-white/20 bg-black/40 p-6 text-center font-cond text-lg font-semibold text-white/60">No bots yet. Add at least one opponent.</div>}
            {s.bots.map((b, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded border-2 border-black/70 bg-black/45 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,.06)]">
                <span className="h-9 w-1.5 rounded-full shadow-[0_0_8px_currentColor]" style={{ background: HEROES[b.hero].accent, color: HEROES[b.hero].accent }} />
                <Input value={b.name} maxLength={16} onChange={e => setBot(i, { name: e.target.value })} className={`h-9 w-32 min-w-0 ${FIELD}`} aria-label="Bot name" />
                <Select value={String(b.hero)} onValueChange={v => setBot(i, { hero: Number(v) })}>
                  <SelectTrigger className={`h-9 w-44 ${FIELD}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{HEROES.map((h, j) => <SelectItem key={j} value={String(j)}>{h.name} · {h.title}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={String(b.skill)} onValueChange={v => setBot(i, { skill: Number(v) })}>
                  <SelectTrigger className={`h-9 w-40 ${FIELD}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{SKILLS.map((k, j) => <SelectItem key={k.id} value={String(j)}><span className="flex items-center gap-2"><RankBadge skill={j} className="h-5 w-5" />{k.label}</span></SelectItem>)}</SelectContent>
                </Select>
                <div className="ml-auto flex">
                  <button className="grid h-9 w-9 place-items-center rounded text-white/70 transition hover:bg-white/10 hover:text-primary" aria-label="Randomise" onClick={() => setBot(i, { ...randomBot(s.bots.filter((_, j) => j !== i).map(x => x.name), b.skill) })}><Dices className="h-5 w-5" /></button>
                  <button className="grid h-9 w-9 place-items-center rounded text-destructive transition hover:bg-destructive/15" aria-label="Remove" onClick={() => up({ bots: s.bots.filter((_, j) => j !== i) })}><Trash2 className="h-5 w-5" /></button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 font-cond text-sm font-bold uppercase tracking-wider text-white/70">Set all to:
            {SKILLS.map((k, j) => <button key={k.id} className={`rounded border-2 border-black/70 bg-black/50 px-3 py-1 font-cond text-sm font-bold uppercase tracking-wider transition hover:bg-white/10 flex items-center gap-1.5 text-white/85`} onClick={() => up({ bots: s.bots.map(b => ({ ...b, skill: j })) })}><RankBadge skill={j} className="h-5 w-5" />{k.label}</button>)}
          </div>
        </PlatePanel>
        <PlatePanel title="Loadout" icon={<SlidersHorizontal className="h-6 w-6 text-primary" />} className="self-start">
          <Field label="Your character">
            <Select value={String(s.hero)} onValueChange={v => up({ hero: Number(v) })}>
              <SelectTrigger className={FIELD}><SelectValue /></SelectTrigger>
              <SelectContent>{HEROES.map((h, j) => <SelectItem key={j} value={String(j)}>{h.name} · {h.title}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          {profile && (
            <Field label="Primary weapon">
              <Select value={String(profile.equipped)} onValueChange={v => onEquip(Number(v))}>
                <SelectTrigger className={FIELD}><SelectValue /></SelectTrigger>
                <SelectContent>{profile.owned.map(id => <SelectItem key={id} value={String(id)}>{WEAPONS[id].name} · {WEAPONS[id].cls}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          )}
          <Field label="Frag limit"><Choice values={[10, 25, 40, 60]} value={s.fragLimit} onChange={v => up({ fragLimit: v })} /></Field>
          <Field label="Time limit"><Choice values={[300, 600, 900, 1200]} format={v => `${v / 60} min`} value={s.timeLimit} onChange={v => up({ timeLimit: v })} /></Field>
          <p className="font-cond text-sm font-semibold text-white/60">Higher bot skill pays more credits. Win a match to unlock a new weapon.</p>
        </PlatePanel>
      </div>
    </Scene>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <div><Label>{label}</Label>{children}</div>;
function Choice({ values, value, onChange, format = String }: { values: number[]; value: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return <div className="grid grid-cols-4 gap-2">{values.map(v => <button key={v} onClick={() => onChange(v)} className={`plate px-1 py-2 font-display text-xl leading-none ${v === value ? 'is-on' : ''}`}>{format(v)}</button>)}</div>;
}
