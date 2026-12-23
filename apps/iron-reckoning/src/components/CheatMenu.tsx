
export const CHEATS: { id: string; key: string; label: string; note: string }[] = [
  { id: 'god', key: '1', label: 'God mode', note: 'Invulnerable (toggle)' },
  { id: 'weapons', key: '2', label: 'All weapons', note: 'Every gun in your inventory' },
  { id: 'ammo', key: '3', label: 'Full ammo', note: 'Mags and reserves stay full (toggle)' },
  { id: 'armor', key: '4', label: 'Mega armor', note: 'Armor to 200%' },
  { id: 'kit', key: '5', label: 'Weapons, ammo & armor', note: 'All three at once' },
  { id: 'invis', key: '6', label: 'Invisibility', note: '+60 seconds each use' },
  { id: 'visor', key: '7', label: 'Light amplification visor', note: 'See in the dark (toggle)' },
  { id: 'dbl', key: '8', label: 'Double damage', note: '+60 seconds each use' },
  { id: 'speed', key: '9', label: 'Speed mode', note: '+25% speed, stacks' },
  { id: 'quad', key: '0', label: 'Quad damage', note: '+30 seconds each use' },
  { id: 'noreload', key: '-', label: 'Never reload', note: 'Mag refills straight from reserve (toggle)' },
  { id: 'fast', key: '=', label: '2x weapon speed', note: 'Double fire rate and reload speed (toggle)' },
  { id: 'fast4', key: '[', label: '4x weapon speed', note: 'Quadruple fire rate and reload (toggle)' },
  { id: 'fast8', key: ']', label: '8x weapon speed', note: 'Eight times fire rate and reload (toggle)' },
  { id: 'dmg8', key: 'K', label: '8x weapon damage', note: 'Every hit lands eight times harder (toggle)' },
  { id: 'moon', key: 'M', label: 'Moon jump', note: 'Jump again in mid-air, higher each time (toggle)' },
];

export function CheatMenu({ onCheat, onClose }: { onCheat: (id: string) => void; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <div className="grain pointer-events-none absolute inset-0" />
      <section className="plate static relative my-auto w-full max-w-2xl text-white">
        <span className="bolt-b left-2" /><span className="bolt-b right-2" />
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="distress title-ink font-display text-5xl uppercase leading-none">Cheats</h2>
          <span className="stencil text-xs">Single-player only</span>
        </div>
        <p className="mt-2 font-cond text-base font-semibold text-white/60">Click a cheat or press its key. Press ` or Esc to close and resume.</p>
        <div className="scratch-rule my-4" />
        <div className="grid gap-2 sm:grid-cols-2">
          {CHEATS.map(c => (
            <button key={c.id} onClick={() => onCheat(c.id)} className="group flex min-w-0 items-center gap-3 rounded border-2 border-black/70 bg-black/50 px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,.06)] transition hover:border-primary/70 hover:bg-primary/20">
              <span className="stencil grid h-8 w-8 shrink-0 place-items-center !p-0 text-sm group-hover:bg-primary group-hover:text-primary-foreground">{c.key}</span>
              <span className="min-w-0"><span className="block font-cond text-base font-bold uppercase leading-tight tracking-wide">{c.label}</span><span className="block font-cond text-xs font-semibold text-white/50">{c.note}</span></span>
            </button>
          ))}
        </div>
        <button className="plate mt-4 w-full py-3 font-display text-2xl uppercase text-primary" onClick={() => onCheat('all')}>Activate all cheats</button>
        <button className="plate is-on mt-3 w-full py-3 font-display text-2xl uppercase" onClick={onClose}>Resume</button>
      </section>
    </div>
  );
}
