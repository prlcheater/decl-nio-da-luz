import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import HudCorners from '@/components/HudCorners'
import Interruptor from '@/components/Interruptor'
import type { ChaveMenu } from '@/lib/menus'

export type MenuItem = { to: string; label: string; desc: string; icon: LucideIcon; code: string; color: string; chave?: ChaveMenu }

/** Bloco dos menus do mestre, do jogador e dos Mini Jogos. `mestre`: com a chave de mostrar aos jogadores. */
export default function MenuTile({ item, mestre, semSeta }: { item: MenuItem; mestre?: boolean; /** A chave ocupa o lugar da seta. */ semSeta?: boolean }) {
  if (mestre && item.chave) return <div className="relative min-w-0"><MenuTile item={item} semSeta /><Interruptor chave={item.chave} nome={item.label} /></div>
  return (
    <Link to={item.to} className="hud-tile group relative flex min-w-0 items-center gap-4 border border-neutral-800 bg-neutral-900/90 px-4 py-4 transition-colors duration-300"
      style={{ '--glow': item.color } as CSSProperties}>
      <HudCorners color={item.color} />
      <span className="font-mono text-[12px] tracking-widest text-neutral-400">{item.code}</span>
      <item.icon size={22} strokeWidth={1.5} style={{ color: item.color }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-title font-semibold text-neutral-100">{item.label}</span>
        <span className="block truncate font-body text-xs text-neutral-500">{item.desc}</span>
      </span>
      {!semSeta && <ChevronRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" style={{ color: item.color }} />}
    </Link>
  )
}
