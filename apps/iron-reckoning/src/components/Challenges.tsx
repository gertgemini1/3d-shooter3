import { Swords } from 'lucide-react';
import { Button } from '@project/components/ui/button';

export function Challenges({ list, onAccept, onDecline }: { list: { roomCode: string; from: string }[]; onAccept: (c: string) => void; onDecline: (c: string) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {list.map(c => (
        <div key={c.roomCode} className="rounded-lg border border-primary/40 bg-card p-4 text-card-foreground shadow-2xl">
          <div className="flex items-center gap-2 font-semibold"><Swords className="h-4 w-4 text-primary" /> <span className="min-w-0 truncate">{c.from} challenged you</span></div>
          <div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={() => onAccept(c.roomCode)}>Join match</Button><Button size="sm" variant="outline" onClick={() => onDecline(c.roomCode)}>Decline</Button></div>
        </div>
      ))}
    </div>
  );
}
