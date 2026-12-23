import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

export const MENU_BG = 'https://images.fillout.com/963798/7g7bfjsdf3/generated-images/9ezLfYsei9mrCVF9KVzTec/img_6m6WyGHkGNSCdZKX.jpg';

/** The painted battlefield backdrop shared by every menu screen. */
export function Scene({ children, className = 'max-w-7xl' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden text-white">
      <img src={MENU_BG} alt="" className="fixed inset-0 h-full w-full object-cover object-[70%_center] blur-[2px]" />
      <svg className="absolute h-0 w-0" aria-hidden><filter id="distress"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" /></filter></svg>
      <div className="fixed inset-0 bg-black/70" /><div className="grain fixed inset-0" />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className={`relative z-10 mx-auto px-4 py-8 sm:px-8 ${className}`}>{children}</motion.div>
    </div>
  );
}

/** Bolted "Menu" sign, painted title, optional right-hand slot. */
export function SceneHeader({ title, onBack, back = 'Menu', right }: { title: string; onBack: () => void; back?: string; right?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-wrap items-center gap-6">
        <button onClick={onBack} className="plate flex items-center gap-2 px-6 py-2 font-display text-xl uppercase tracking-wide"><ArrowLeft className="h-5 w-5" /> {back}</button>
        <h1 className="distress title-ink min-w-0 font-display text-5xl uppercase leading-none sm:text-6xl">{title}</h1>
      </div>
      {right}
    </header>
  );
}

/** A rusted steel plate with corner bolts. */
export function PlatePanel({ title, icon, action, className = '', children }: { title?: string; icon?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`plate static space-y-5 ${className}`}>
      <span className="bolt-b left-2" /><span className="bolt-b right-2" />
      {title && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="distress flex items-center gap-2 font-display text-3xl uppercase leading-none tracking-wide">{icon}{title}</h2>
            {action}
          </div>
          <div className="scratch-rule" />
        </>
      )}
      {children}
    </section>
  );
}

export const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-2 font-cond text-sm font-bold uppercase tracking-wider text-white/85">{children}</div>;

/** Dark inset field styling for inputs and select triggers on plates. */
export const FIELD = 'border-2 border-black/70 bg-black/55 font-cond text-base font-semibold text-white shadow-[inset_0_2px_6px_rgba(0,0,0,.7)] placeholder:text-white/35 focus-visible:ring-primary';
