/** Stamped-metal rank insignia for bot difficulty: chevrons that grow with rank, a skull for Nightmare, a wreathed star for Godlike. */
const METAL = [
  ['#e9c9a0', '#8a5a2b'], // recruit: bronze
  ['#e6ecf2', '#6b7682'], // soldier: steel
  ['#fff1b0', '#b8860b'], // veteran: gold
  ['#ffb08a', '#9f1d1d'], // nightmare: blood iron
  ['#fff7cc', '#d4a017'], // godlike: bright gold
];

export function RankBadge({ skill, className = 'h-6 w-6' }: { skill: number; className?: string }) {
  const [hi, lo] = METAL[skill] ?? METAL[0]; const id = `rk${skill}`;
  const chev = (y: number) => <path key={y} d={`M5 ${y} L16 ${y - 6} L27 ${y} L27 ${y + 4} L16 ${y - 2} L5 ${y + 4}Z`} fill={`url(#${id})`} stroke="#120e0a" strokeWidth="1" strokeLinejoin="round" />;
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hi} /><stop offset="1" stopColor={lo} /></linearGradient></defs>
      {skill <= 2 && [24, 17, 10].slice(0, skill + 1).map(chev)}
      {skill === 3 && <>
        {chev(27)}
        <path d="M16 3c-5.5 0-9 3.6-9 8.3 0 2.8 1.3 4.6 3 5.6V20h12v-3.1c1.7-1 3-2.8 3-5.6C25 6.6 21.5 3 16 3Z" fill={`url(#${id})`} stroke="#120e0a" strokeWidth="1" />
        <circle cx="12.3" cy="12" r="2.3" fill="#120e0a" /><circle cx="19.7" cy="12" r="2.3" fill="#120e0a" /><path d="M16 14.5l-1.3 2.4h2.6Z" fill="#120e0a" />
        <path d="M13 20v-2M16 20v-2M19 20v-2" stroke="#120e0a" strokeWidth="1" />
      </>}
      {skill >= 4 && <>
        <path d="M6 26C2 20 3 11 8 6M26 26c4-6 3-15-2-20" fill="none" stroke={`url(#${id})`} strokeWidth="2.4" strokeLinecap="round" />
        {[0, 1, 2, 3].map(k => <g key={k}><ellipse cx={5.2 + k * 0.4} cy={22 - k * 4.5} rx="1.8" ry="1" transform={`rotate(-50 ${5.2 + k * 0.4} ${22 - k * 4.5})`} fill={hi} /><ellipse cx={26.8 - k * 0.4} cy={22 - k * 4.5} rx="1.8" ry="1" transform={`rotate(50 ${26.8 - k * 0.4} ${22 - k * 4.5})`} fill={hi} /></g>)}
        <path d="M16 4l3.1 7 7.4.6-5.7 4.8 1.8 7.3L16 19.8l-6.6 3.9 1.8-7.3-5.7-4.8 7.4-.6Z" fill={`url(#${id})`} stroke="#120e0a" strokeWidth="1" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 3px rgba(255,200,60,.8))' }} />
      </>}
    </svg>
  );
}
