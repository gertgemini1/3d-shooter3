import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { closeRoom, getRoom, postSignal } from '../lib/multiplayer.functions';
import { connect, type NetLink, type Peer } from '../game/net';

export interface NetMatch { link: NetLink; peer: Peer; settings: any; roomCode: string }

/** Runs the handshake for a match room and hands back the open link. */
export function Lobby({ roomCode, me, onReady, onCancel }: { roomCode: string; me: Peer; onReady: (m: NetMatch) => void; onCancel: () => void }) {
  const [status, setStatus] = useState('Opening the match…'); const [error, setError] = useState('');
  const stopped = useRef(false);
  useEffect(() => {
    stopped.current = false;
    connect({ get: () => getRoom({ data: { roomCode } }), post: signal => postSignal({ data: { roomCode, signal } }) }, me, () => stopped.current, setStatus)
      .then(r => { if (!stopped.current) onReady({ ...r, roomCode }); else r.link.close(); })
      .catch(e => { if (!stopped.current) setError(e.message || 'Connection failed'); });
    return () => { stopped.current = true; };
  }, [roomCode]);
  const cancel = () => { stopped.current = true; void closeRoom({ data: { roomCode } }).catch(() => {}); onCancel(); };
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-foreground">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
        <h2 className="font-display text-4xl uppercase">2-player match</h2>
        {error ? <p className="mt-4 text-destructive">{error}</p> : <p className="mt-4 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {status}</p>}
        <p className="mt-3 text-xs text-muted-foreground">Keep this screen open. The match starts as soon as you're both connected.</p>
        <Button variant="outline" className="mt-6" onClick={cancel}>{error ? 'Back' : 'Cancel'}</Button>
      </div>
    </div>
  );
}
