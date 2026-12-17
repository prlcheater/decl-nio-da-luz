import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronRight, LogOut, Swords, type LucideIcon } from 'lucide-react'
import Reveal from '@/components/Reveal'

// 4.0: menus no estilo de console de jogo (Animus / Star Rail / Cyberpunk):
// cabeçalho grande com régua, painel de lançamento em destaque e blocos altos
// com índice, barra de cor e seta que acendem no hover.
export type MenuItem = { to: string; label: string; desc: string; icon: LucideIcon; code: string; color: string }

export function MenuHeader({ kicker, title, subtitle, onExit }: { kicker: string; title: string; subtitle: string; onExit: () => void }) {
  return (
    <Reveal trigger="mount" className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        <p className="gm-kicker font-mono text-[12px] uppercase tracking-[0.35em] text-neutral-500">{kicker}</p>
        <h1 className="mt-3 font-title text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
        <p className="mt-2 font-body text-sm text-neutral-500">{subtitle}</p>
      </div>
      <button onClick={onExit} className="flex shrink-0 items-center gap-2 border border-neutral-800 px-3 py-2 font-mono text-[12px] uppercase tracking-widest text-neutral-500 transition-colors duration-300 hover:border-neutral-600 hover:text-neutral-200">
        <LogOut size={14} strokeWidth={1.75} /> Sair
      </button>
    </Reveal>
  )
}

export function LaunchPanel({ kicker, title, desc }: { kicker: string; title: string; desc: string }) {
  return (
    <Link to="/player/vtt" className="gm-launch group relative flex h-full min-h-[15rem] flex-col justify-between overflow-hidden border border-violet-500/30 bg-neutral-950/80 p-6 sm:p-8">
      <span className="vtt-launch-scan" aria-hidden />
      <span className="gm-launch-grid" aria-hidden />
      <div className="relative flex items-center justify-between">
        <span className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.3em] text-violet-300/80">
          <span className="gm-dot" /> {kicker}
        </span>
        <Swords size={22} strokeWidth={1.5} className="text-violet-300/70" />
      </div>
      <div className="relative">
        <p className="font-title text-3xl font-bold text-white sm:text-4xl">{title}</p>
        <p className="mt-2 max-w-md font-body text-sm text-neutral-400">{desc}</p>
        <span className="mt-6 inline-flex items-center gap-2 border border-violet-400/60 bg-violet-500/15 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.25em] text-violet-100 transition-colors duration-300 group-hover:bg-violet-500/35">
          Entrar <ChevronRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  )
}

export function MenuTile({ item, tall }: { item: MenuItem; tall?: boolean }) {
  return (
    <Link to={item.to} className={'gm-tile group relative flex flex-col justify-between overflow-hidden border border-neutral-800/80 bg-neutral-950/70 p-5 ' + (tall ? 'min-h-[15rem]' : 'min-h-[9.5rem]')}
      style={{ '--c': item.color } as CSSProperties}>
      <div className="flex items-start justify-between">
        <span className="font-mono text-[12px] tracking-[0.3em] text-neutral-600 transition-colors duration-300 group-hover:text-[color:var(--c)]">{item.code}</span>
        <ArrowUpRight size={16} className="text-neutral-700 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[color:var(--c)]" />
      </div>
      <div className="mt-6 flex items-end gap-4">
        <item.icon size={26} strokeWidth={1.4} style={{ color: item.color }} className="shrink-0" />
        <span className="min-w-0">
          <span className="block font-title text-lg font-semibold leading-tight text-neutral-100">{item.label}</span>
          <span className="mt-1 block font-body text-xs text-neutral-500">{item.desc}</span>
        </span>
      </div>
    </Link>
  )
}

export function MenuSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <p className="gm-kicker mb-4 font-mono text-[12px] uppercase tracking-[0.35em] text-neutral-500">{label}</p>
      {children}
    </section>
  )
}
