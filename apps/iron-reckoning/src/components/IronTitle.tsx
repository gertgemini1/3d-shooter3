/** Rusted, riveted steel lettering wrapped in barbed wire, lit from the burning castle on the right. */
const RUST = '/assets/tex/rusty_metal_04_diff.jpg';

// Deterministic pseudo-random so server and browser render the same marks.
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const WORDS = [
  { id: 'iron', text: 'IRON', x: 30, y: 285, size: 310, len: 660, top: 60, bottom: 270 },
  { id: 'reck', text: 'RECKONING', x: 10, y: 585, size: 240, len: 980, top: 420, bottom: 570 },
];

function wirePath(y0: number, y1: number, amp: number, phase: number) {
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, x = -20 + t * 1040, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 3 + phase) * amp;
    pts.push(`${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
}
function barbs(y0: number, y1: number, amp: number, phase: number, seed: number) {
  return Array.from({ length: 16 }, (_, i) => {
    const t = (i + 0.5) / 16, x = -20 + t * 1040, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 3 + phase) * amp, r = rnd(seed + i) * 60;
    return { x, y, r };
  });
}
const WIRES = [
  { y0: 330, y1: 250, amp: 26, phase: 0.4, seed: 1 },
  { y0: 380, y1: 470, amp: 22, phase: 2.2, seed: 40 },
];

export function IronTitle() {
  return (
    <h1 className="select-none" aria-label="Iron Reckoning">
      <svg viewBox="0 0 1000 640" className="w-full max-w-[44rem] overflow-visible" aria-hidden>
        <Defs />
        <ellipse cx="760" cy="330" rx="260" ry="170" fill="url(#ir-fire)" className="ir-flicker" />
        {WORDS.map(w => <Word key={w.id} w={w} />)}
        {WIRES.map((wr, i) => <Wire key={i} {...wr} />)}
      </svg>
    </h1>
  );
}

function Word({ w }: { w: (typeof WORDS)[number] }) {
  const t = { x: w.x, y: w.y, fontSize: w.size, textLength: w.len, lengthAdjust: 'spacingAndGlyphs' as const, className: 'ir-font' };
  const rivets = Array.from({ length: Math.round(w.len / 38) }, (_, i) => w.x + 18 + i * 38);
  const holes = Array.from({ length: w.id === 'iron' ? 5 : 6 }, (_, i) => ({ x: w.x + 40 + rnd(i + w.size) * (w.len - 80), y: w.top + 40 + rnd(i * 3 + w.size) * (w.bottom - w.top - 80), r: 7 + rnd(i * 7) * 5 }));
  return (
    <g>
      <clipPath id={`ir-clip-${w.id}`}><text {...t}>{w.text}</text></clipPath>
      <text {...t} fill="none" stroke="#ff7a1a" strokeWidth="22" strokeLinejoin="miter" filter="url(#ir-glow)" opacity=".75">{w.text}</text>
      <text {...t} fill="#0b0705" stroke="#0b0705" strokeWidth="16" strokeLinejoin="miter" transform="translate(4 8)">{w.text}</text>
      <text {...t} fill="none" stroke="#2a1a10" strokeWidth="12" strokeLinejoin="miter">{w.text}</text>
      <text {...t} fill="url(#ir-steel)" filter="url(#ir-bevel)">{w.text}</text>
      <g clipPath={`url(#ir-clip-${w.id})`}>
        <rect x="0" y={w.top - 40} width="1000" height={w.bottom - w.top + 80} fill="url(#ir-rust)" opacity=".55" style={{ mixBlendMode: 'multiply' }} />
        <rect x="0" y={w.top - 40} width="1000" height={w.bottom - w.top + 80} fill="url(#ir-heat)" style={{ mixBlendMode: 'overlay' }} />
        {rivets.map((x, i) => [w.top + 26, w.bottom - 22].map(y => <Rivet key={`${i}-${y}`} x={x} y={y} />))}
        {holes.map((h, i) => <Hole key={i} {...h} />)}
      </g>
      <text {...t} fill="none" stroke="#d9dde2" strokeWidth="1.5" opacity=".55" transform="translate(0 -1.5)">{w.text}</text>
    </g>
  );
}

const Rivet = ({ x, y }: { x: number; y: number }) => (
  <g><circle cx={x + 1.5} cy={y + 2} r="6.5" fill="#000" opacity=".6" /><circle cx={x} cy={y} r="6" fill="url(#ir-rivet)" /></g>
);
const Hole = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <circle cx={x} cy={y} r={r * 1.9} fill="url(#ir-dent)" />
    {Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + r; return <path key={i} d={`M${x} ${y} L${x + Math.cos(a) * r * 2.6} ${y + Math.sin(a) * r * 2.6}`} stroke="#1a120d" strokeWidth="1.4" opacity=".7" />; })}
    <circle cx={x} cy={y} r={r} fill="#050302" stroke="#8a8f96" strokeWidth="2" />
    <circle cx={x + r * 0.2} cy={y + r * 0.25} r={r * 0.55} fill="#000" />
  </g>
);

function Wire({ y0, y1, amp, phase, seed }: (typeof WIRES)[number]) {
  const d = wirePath(y0, y1, amp, phase);
  return (
    <g>
      <path d={d} fill="none" stroke="#000" strokeWidth="7" opacity=".55" transform="translate(3 5)" />
      <path d={d} fill="none" stroke="#3b3632" strokeWidth="5" />
      <path d={d} fill="none" stroke="#a9a49c" strokeWidth="1.6" strokeDasharray="10 6" />
      {barbs(y0, y1, amp, phase, seed).map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.r})`}>
          <circle r="5" fill="#2d2925" stroke="#8d877f" strokeWidth="1.2" />
          <path d="M-14 -9 L14 9 M-14 9 L14 -9" stroke="#2d2925" strokeWidth="4" strokeLinecap="round" />
          <path d="M-14 -9 L14 9 M-14 9 L14 -9" stroke="#b9b3aa" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function Defs() {
  return (
    <defs>
      <linearGradient id="ir-steel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f2f4f6" /><stop offset=".22" stopColor="#b7bcc2" /><stop offset=".48" stopColor="#5d6066" />
        <stop offset=".52" stopColor="#3a3c40" /><stop offset=".7" stopColor="#9da2a8" /><stop offset="1" stopColor="#e3e6ea" />
      </linearGradient>
      <linearGradient id="ir-heat" x1="0" y1="0" x2="1" y2="0">
        <stop offset=".45" stopColor="#000" stopOpacity="0" /><stop offset=".85" stopColor="#ff6a00" stopOpacity=".55" /><stop offset="1" stopColor="#ffb347" stopOpacity=".8" />
      </linearGradient>
      <pattern id="ir-rust" patternUnits="userSpaceOnUse" width="320" height="320"><image href={RUST} width="320" height="320" preserveAspectRatio="xMidYMid slice" /></pattern>
      <radialGradient id="ir-rivet" cx=".35" cy=".3" r=".75"><stop offset="0" stopColor="#ffffff" /><stop offset=".35" stopColor="#a7a39d" /><stop offset=".8" stopColor="#4a3a2e" /><stop offset="1" stopColor="#1a120c" /></radialGradient>
      <radialGradient id="ir-dent"><stop offset=".5" stopColor="#2a1a10" stopOpacity=".7" /><stop offset=".75" stopColor="#7a5236" stopOpacity=".5" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      <radialGradient id="ir-fire"><stop offset="0" stopColor="#ffb347" stopOpacity=".55" /><stop offset=".45" stopColor="#ff5a00" stopOpacity=".25" /><stop offset="1" stopColor="#ff3c00" stopOpacity="0" /></radialGradient>
      <filter id="ir-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10" /></filter>
      <filter id="ir-bevel" x="-5%" y="-5%" width="110%" height="110%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b" />
        <feSpecularLighting in="b" surfaceScale="6" specularConstant=".9" specularExponent="22" lightingColor="#fff4e0" result="s"><fePointLight x="250" y="-300" z="400" /></feSpecularLighting>
        <feComposite in="s" in2="SourceAlpha" operator="in" result="sp" />
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2" result="d" />
        <feComposite in="sp" in2="d" operator="arithmetic" k1="0" k2=".75" k3="1" k4="0" />
      </filter>
    </defs>
  );
}
