import { useEffect, useRef } from 'react';

// Fires in the menu art, as fractions of the 2560x1664 picture: [x, y, spread, strength]
const FIRES: [number, number, number, number][] = [
  [0.615, 0.27, 0.02, 1.4], [0.66, 0.23, 0.015, 0.9], [0.785, 0.42, 0.025, 1.2], [0.535, 0.43, 0.015, 0.9],
  [0.525, 0.52, 0.02, 0.8], [0.70, 0.40, 0.02, 0.7], [0.585, 0.76, 0.03, 0.6], [0.37, 0.53, 0.01, 0.4],
];
const IW = 2560, IH = 1664;

/** Embers rising from the burning castle, drawn over the cover-fitted background (object-position 70% center). */
export function Embers() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const ctx = c.getContext('2d')!; let raf = 0; let last = performance.now();
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; ph: number };
    const ps: P[] = []; const total = FIRES.reduce((s, f) => s + f[3], 0);
    const fit = () => { const W = c.clientWidth, H = c.clientHeight; const k = Math.max(W / IW, H / IH); return { k, ox: (W - IW * k) * 0.7, oy: (H - IH * k) * 0.5 }; };
    const resize = () => { c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; };
    resize(); addEventListener('resize', resize);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const { k, ox, oy } = fit(); const s = k * IW / 1000; // world units: 1 = 1/1000 of picture width
      for (let n = 0; n < 40 * dt * total; n++) {
        let pick = Math.random() * total, f = FIRES[0]; for (const x of FIRES) { pick -= x[3]; if (pick <= 0) { f = x; break; } }
        ps.push({ x: f[0] + (Math.random() - 0.5) * f[2], y: f[1] + (Math.random() - 0.3) * 0.01, vx: 0.004 + Math.random() * 0.01, vy: -(0.02 + Math.random() * 0.035), life: 0, max: 2 + Math.random() * 3.5, r: 0.6 + Math.random() * 1.4, ph: Math.random() * 6 });
      }
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.globalCompositeOperation = 'lighter';
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]; p.life += dt; if (p.life > p.max) { ps.splice(i, 1); continue; }
        p.vx += Math.sin(now / 700 + p.ph) * 0.006 * dt; p.vy *= 1 - 0.15 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const t = p.life / p.max; const a = (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9) * (0.6 + 0.4 * Math.sin(now / 90 + p.ph * 7));
        const X = ox + p.x * IW * k, Y = oy + p.y * IH * k, r = p.r * s * (1 - t * 0.5);
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, r * 3);
        g.addColorStop(0, `hsla(${45 - t * 25}, 100%, ${75 - t * 20}%, ${a})`); g.addColorStop(0.35, `hsla(${28 - t * 15}, 100%, 50%, ${a * 0.5})`); g.addColorStop(1, 'hsla(15, 100%, 40%, 0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, r * 3, 0, 6.283); ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
