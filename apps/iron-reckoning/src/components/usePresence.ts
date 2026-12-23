import { useEffect, useState } from 'react';
import { heartbeat } from '../lib/multiplayer.functions';

/** Keeps the player marked online and collects friends' match challenges. */
export function usePresence(active: boolean) {
  const [list, setList] = useState<{ roomCode: string; from: string }[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const beat = () => heartbeat().then(r => { if (live) setList(r); }).catch(() => {});
    beat(); const id = setInterval(beat, 15000);
    return () => { live = false; clearInterval(id); };
  }, [active]);
  return { list: active ? list.filter(c => !dismissed.includes(c.roomCode)) : [], dismiss: (c: string) => setDismissed(d => [...d, c]) };
}
