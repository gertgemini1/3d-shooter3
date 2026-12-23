// Direct browser-to-browser link for 2-player matches. The server only passes the handshake between the two players.
export type NetMsg = Record<string, any> & { t: string };
export interface Peer { name: string; hero: number }

export class NetLink {
  pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] });
  ch: RTCDataChannel | null = null; handlers = new Set<(m: NetMsg) => void>(); onClose: (() => void) | null = null;
  constructor(public role: 'host' | 'guest') {}
  send(m: NetMsg) { if (this.ch?.readyState === 'open') this.ch.send(JSON.stringify(m)); }
  on(fn: (m: NetMsg) => void) { this.handlers.add(fn); return () => { this.handlers.delete(fn); }; }
  wire(ch: RTCDataChannel) {
    this.ch = ch;
    ch.onmessage = e => { try { const m = JSON.parse(e.data); this.handlers.forEach(h => h(m)); } catch { /* ignore bad packet */ } };
    ch.onclose = () => this.onClose?.();
  }
  opened(ms = 25000) {
    return new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error("Couldn't reach your friend. One of your networks may be blocking direct connections.")), ms);
      const check = () => { if (this.ch?.readyState === 'open') { clearTimeout(t); res(); } else setTimeout(check, 100); };
      check();
    });
  }
  close() { try { this.ch?.close(); this.pc.close(); } catch { /* already closed */ } }
}

function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>(res => {
    const t = setTimeout(res, 4000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

interface Api {
  get: () => Promise<{ role: 'host' | 'guest'; status: string; settings: string; hostSignal: string; guestSignal: string }>;
  post: (signal: string) => Promise<void>;
}

/** Runs the handshake for either side and resolves once the direct link is open. */
export async function connect(api: Api, me: Peer, stop: () => boolean, status: (s: string) => void) {
  const room = await api.get();
  const link = new NetLink(room.role);
  const pc = link.pc; let peer: Peer = { name: 'Friend', hero: 0 };
  try {
    if (room.role === 'host') {
      link.wire(pc.createDataChannel('game', { ordered: true }));
      await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
      await api.post(JSON.stringify({ sdp: pc.localDescription, ...me }));
      status('Waiting for your friend to join…');
      for (;;) {
        if (stop()) throw new Error('cancelled');
        const r = await api.get();
        if (r.status === 'Closed') throw new Error('Your friend declined or the match was closed');
        if (r.guestSignal) { const g = JSON.parse(r.guestSignal); peer = { name: g.name, hero: g.hero }; await pc.setRemoteDescription(g.sdp); break; }
        await sleep(1500);
      }
    } else {
      pc.ondatachannel = e => link.wire(e.channel);
      status('Waiting for the host…');
      let h: any;
      for (;;) {
        if (stop()) throw new Error('cancelled');
        const r = await api.get();
        if (r.status === 'Closed') throw new Error('The host closed this match');
        if (r.hostSignal) { h = JSON.parse(r.hostSignal); break; }
        await sleep(1500);
      }
      peer = { name: h.name, hero: h.hero };
      await pc.setRemoteDescription(h.sdp);
      await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
      await api.post(JSON.stringify({ sdp: pc.localDescription, ...me }));
    }
    status('Connecting directly…');
    await link.opened();
    return { link, peer, settings: JSON.parse((await api.get()).settings || '{}') };
  } catch (e) { link.close(); throw e; }
}
