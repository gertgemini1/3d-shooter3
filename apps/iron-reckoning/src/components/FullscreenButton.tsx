import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { enterFullscreen } from '../game/arena';

const isFull = () => !!(document.fullscreenElement || (document as any).webkitFullscreenElement);

/** Goes fullscreen on the first click/tap/key press (browsers forbid it without one), re-enters after it's left, and shows a toggle at the top. */
export function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(isFull());
    const go = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-fs-toggle]')) return;
      if (e instanceof KeyboardEvent && e.key === 'Escape') return;
      if (!isFull()) enterFullscreen();
    };
    sync();
    enterFullscreen(); // works when the page was opened by a click (rare); harmless otherwise
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    window.addEventListener('pointerdown', go, true);
    window.addEventListener('keydown', go, true);
    window.addEventListener('focus', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      window.removeEventListener('pointerdown', go, true);
      window.removeEventListener('keydown', go, true);
      window.removeEventListener('focus', sync);
    };
  }, []);
  const toggle = () => {
    if (isFull()) { const d: any = document; (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.())?.catch?.(() => {}); }
    else enterFullscreen();
  };
  return (
    <button
      data-fs-toggle
      onClick={toggle}
      title={full ? 'Exit fullscreen' : 'Go fullscreen'}
      aria-label={full ? 'Exit fullscreen' : 'Go fullscreen'}
      className="fixed left-1/2 top-2 z-[100] -translate-x-1/2 rounded-md border border-white/15 bg-black/50 p-1.5 text-white/80 backdrop-blur transition hover:bg-black/70 hover:text-white"
    >
      {full ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
    </button>
  );
}
