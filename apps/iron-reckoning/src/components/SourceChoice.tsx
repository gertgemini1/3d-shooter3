import { useEffect, useState } from 'react';
import { Globe, HardDrive } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { lastSource, offlineReady, setSource } from '../game/install';

/** When the game is saved offline, asks whether to play from the device copy or stream from the web. */
export function useSourceChoice(start: () => void) {
  const [ready, setReady] = useState(false); const [open, setOpen] = useState(false); const [pref, setPref] = useState<'local' | 'web'>('local');
  useEffect(() => { void offlineReady().then(setReady); setPref(lastSource()); }, []);
  const choose = (m: 'local' | 'web') => { setOpen(false); void setSource(m); start(); };
  const begin = () => (ready ? setOpen(true) : start());
  const dialog = (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-white/15 bg-black/90 text-white">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl uppercase tracking-wide">Where should the game load from?</DialogTitle>
          <DialogDescription className="font-cond text-white/65">You have the full game saved on this device.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Choice icon={<HardDrive className="h-7 w-7" />} title="Local" hint="Loads from your saved copy. Fastest, works with no signal." on={pref === 'local'} onClick={() => choose('local')} />
          <Choice icon={<Globe className="h-7 w-7" />} title="Web" hint="Streams files from the server, so you get any latest updates." on={pref === 'web'} onClick={() => choose('web')} />
        </div>
      </DialogContent>
    </Dialog>
  );
  return { begin, dialog };
}

const Choice = ({ icon, title, hint, on, onClick }: { icon: React.ReactNode; title: string; hint: string; on: boolean; onClick: () => void }) => (
  <button onClick={onClick} className={`plate flex flex-col items-start gap-2 px-5 py-4 text-left ${on ? 'is-on' : ''}`}>
    <span className="ico">{icon}</span>
    <span className="font-display text-2xl uppercase leading-none">{title}</span>
    <span className="hint font-cond text-sm font-semibold text-white/60">{hint}</span>
  </button>
);
