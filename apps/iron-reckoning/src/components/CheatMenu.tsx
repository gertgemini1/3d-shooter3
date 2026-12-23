import { Button } from '@project/components/ui/button';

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
  { id: 'moon', key: 'M', label: 'Moon jump', note: 'Jump again in mid-air, higher each time (toggle)' },
];

export function CheatMenu({ onCheat, onClose }: { onCheat: (id: string) => void; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-lg border border-white/10 bg-zinc-950/95 p-5 text-white shadow-2xl">
        <div className="mb-1 font-display text-3xl uppercase text-primary">Cheats</div>
        <p className="mb-4 text-sm text-white/55">Click a cheat or press its number. Press ` or Esc to close and resume.</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CHEATS.map(c => (
            <button key={c.id} onClick={() => onCheat(c.id)} className="flex min-w-0 items-start gap-3 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:border-primary hover:bg-primary/15">
              <span className="font-mono text-primary">{c.key}</span>
              <span className="min-w-0"><span className="block text-sm font-semibold">{c.label}</span><span className="block text-xs text-white/50">{c.note}</span></span>
            </button>
          ))}
        </div>
        <Button className="mt-4 w-full" onClick={onClose}>Resume</Button>
      </div>
    </div>
  );
}
