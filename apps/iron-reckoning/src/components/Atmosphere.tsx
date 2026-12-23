import { useEffect, useRef } from 'react';

// Positions are fractions of the 2560x1664 menu picture, same fit as Embers.
const IW = 2560, IH = 1664;
// Smoke plumes: [x, y, width, rate]
const PLUMES: [number, number, number, number][] = [[0.665, 0.33, 0.03, 1.6], [0.44, 0.41, 0.02, 0.9], [0.62, 0.42, 0.015, 0.5], [0.79, 0.43, 0.02, 0.6], [0.36, 0.53, 0.01, 0.35]];
const SKY_BOTTOM = 0.36;

function sprite(rgb: string, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.5, `rgba(${rgb},.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}

/** Smoke from the burning castle, drifting storm clouds and the odd lightning flash, pinned to the menu art. */
export function Atmosphere() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const ctx = c.getContext('2d')!; let raf = 0; let last = performance.now();
    const smokeImg = sprite('38,32,30'), cloudImg = sprite('22,22,28');
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; rot: number };
    const smoke: P[] = [];
    const clouds = Array.from({ length: 14 }, () => ({ x: Math.random() * 1.3 - 0.15, y: Math.random() * SKY_BOTTOM * 0.85, r: 0.08 + Math.random() * 0.12, v: 0.003 + Math.random() * 0.006, a: 0.25 + Math.random() * 0.3 }));
    let flash = 0, nextFlash = performance.now() + 4000 + Math.random() * 8000, bolt: [number, number][] | null = null, flashX = 0.3;
    const total = PLUMES.reduce((s, p) => s + p[3], 0);
    const fit = () => { const W = c.clientWidth, H = c.clientHeight; const k = Math.max(W / IW, H / IH); return { k, ox: (W - IW * k) * 0.7, oy: (H - IH * k) * 0.5 }; };
    const resize = () => { c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; };
    resize(); addEventListener('resize', resize);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const { k, ox, oy } = fit(); const X = (fx: number) => ox + fx * IW * k, Y = (fy: number) => oy + fy * IH * k, S = IW * k;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, c.width, c.height);

      // Lightning: a flash lights the sky from behind the clouds, sometimes with a visible bolt.
      if (now > nextFlash) {
        flash = 1; flashX = 0.1 + Math.random() * 0.55; nextFlash = now + 6000 + Math.random() * 12000;
        bolt = Math.random() < 0.6 ? (() => { const pts: [number, number][] = [[flashX, 0.02]]; let x = flashX, y = 0.02; while (y < SKY_BOTTOM - 0.02) { y += 0.02 + Math.random() * 0.03; x += (Math.random() - 0.5) * 0.03; pts.push([x, y]); } return pts; })() : null;
      }
      if (flash > 0) {
        const f = flash * (0.6 + 0.4 * Math.sin(now / 25)); flash = Math.max(0, flash - dt * 2.4);
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(X(flashX), Y(0.12), 0, X(flashX), Y(0.12), S * 0.35);
        g.addColorStop(0, `rgba(190,200,255,${0.35 * f})`); g.addColorStop(1, 'rgba(120,130,200,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, c.clientWidth, Y(SKY_BOTTOM + 0.1));
        if (bolt && flash > 0.4) {
          ctx.strokeStyle = `rgba(225,232,255,${f})`; ctx.lineWidth = Math.max(1, S * 0.0012); ctx.shadowColor = 'rgba(160,180,255,.9)'; ctx.shadowBlur = 14;
          ctx.beginPath(); bolt.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke(); ctx.shadowBlur = 0;
        }
      }

      // Drifting cloud banks, fading out toward the horizon.
      ctx.globalCompositeOperation = 'source-over';
      for (const cl of clouds) {
        cl.x += cl.v * dt; if (cl.x - cl.r > 1.1) { cl.x = -0.15 - cl.r; cl.y = Math.random() * SKY_BOTTOM * 0.85; }
        const fade = Math.max(0, 1 - cl.y / SKY_BOTTOM); const w = cl.r * S;
        ctx.globalAlpha = cl.a * fade; ctx.drawImage(cloudImg, X(cl.x) - w, Y(cl.y) - w * 0.35, w * 2, w * 0.7);
      }

      // Smoke rising from the fires and leaning with the wind.
      for (let n = 0; n < 14 * dt * total; n++) {
        let pick = Math.random() * total, p = PLUMES[0]; for (const q of PLUMES) { pick -= q[3]; if (pick <= 0) { p = q; break; } }
        smoke.push({ x: p[0] + (Math.random() - 0.5) * p[2], y: p[1], vx: 0.004 + Math.random() * 0.006, vy: -(0.018 + Math.random() * 0.014), life: 0, max: 7 + Math.random() * 6, r: 0.008 + Math.random() * 0.008, rot: Math.random() * 6 });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i]; p.life += dt; if (p.life > p.max) { smoke.splice(i, 1); continue; }
        p.x += (p.vx + Math.sin(now / 2000 + p.rot) * 0.002) * dt; p.y += p.vy * dt; p.vy *= 1 - 0.05 * dt;
        const t = p.life / p.max; const r = (p.r + t * 0.05) * S;
        ctx.globalAlpha = (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.55;
        ctx.drawImage(smokeImg, X(p.x) - r, Y(p.y) - r, r * 2, r * 2);
        // Underside lit orange by the fire while the puff is young.
        if (t < 0.35) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.35 - t) * 0.35; ctx.drawImage(sprite_glow, X(p.x) - r * 0.8, Y(p.y) - r * 0.4, r * 1.6, r * 1.6); ctx.globalCompositeOperation = 'source-over'; }
      }
      ctx.globalAlpha = 1;
    };
    const sprite_glow = sprite('255,110,30', 64);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
