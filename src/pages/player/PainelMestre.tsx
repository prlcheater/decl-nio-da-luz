import type { CSSProperties } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ChevronRight, Dices, LogOut, Skull, Sparkles, Swords, UserRound, Users, type LucideIcon } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'

type Item = { to: string; label: string; desc: string; icon: LucideIcon; code: string; color: string }

// Gestão agrupada: quem está na mesa, quem enfrenta a mesa e o registro.
const ROSTER: Item[] = [
  { to: '/player/mestre/elementalistas', label: 'Elementalistas', desc: 'Fichas dos jogadores.', icon: Sparkles, code: '01', color: '#a78bfa' },
  { to: '/player/mestre/npcs', label: 'Personagens do Mundo', desc: 'NPCs com ficha completa.', icon: Users, code: '02', color: '#7dd3fc' },
  { to: '/player/mestre/inimigos', label: 'Inimigos', desc: 'Cadastro e instâncias.', icon: Skull, code: '03', color: '#f87171' },
  { to: '/player/mestre/dados', label: 'Central de Dados', desc: 'Rolagens da mesa.', icon: Dices, code: '04', color: '#fbbf24' },
]

/** Cantos de HUD (quatro "colchetes") em volta de um bloco. */
function HudCorners({ color }: { color: string }) {
  const c = 'pointer-events-none absolute h-3 w-3 border-current'
  return (
    <span aria-hidden style={{ color }}>
      <span className={c + ' left-0 top-0 border-l-2 border-t-2'} />
      <span className={c + ' right-0 top-0 border-r-2 border-t-2'} />
      <span className={c + ' bottom-0 left-0 border-b-2 border-l-2'} />
      <span className={c + ' bottom-0 right-0 border-b-2 border-r-2'} />
    </span>
  )
}

function Tile({ item }: { item: Item }) {
  return (
    <Link to={item.to} className="hud-tile group relative flex items-center gap-4 border border-neutral-800 bg-neutral-900/90 px-4 py-4 transition-colors duration-300"
      style={{ '--glow': item.color } as CSSProperties}>
      <HudCorners color={item.color} />
      <span className="font-mono text-[11px] tracking-widest text-neutral-600">{item.code}</span>
      <item.icon size={22} strokeWidth={1.5} style={{ color: item.color }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-title font-semibold text-neutral-100">{item.label}</span>
        <span className="block truncate font-body text-xs text-neutral-500">{item.desc}</span>
      </span>
      <ChevronRight size={16} className="text-neutral-600 transition-transform duration-300 group-hover:translate-x-0.5" style={{ color: item.color }} />
    </Link>
  )
}

export default function PainelMestre() {
  const { isMestre, profile, signOut } = useAuth()

  if (!isMestre) return <Navigate to="/player" replace />

  return (
    <div className="character-sheet mx-auto max-w-3xl px-6 py-16">
      <Reveal trigger="mount" className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">Console do mestre</p>
          <h1 className="text-silver font-title font-bold text-3xl">Área do Mestre</h1>
          <p className="mt-1 font-body text-sm text-neutral-500">Acesso de mestre{profile ? `, ${profile.username}` : ''}.</p>
        </div>
        <button onClick={signOut} className="flex items-center gap-1.5 font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-neutral-300">
          <LogOut size={14} strokeWidth={1.75} />
          Sair
        </button>
      </Reveal>

      {/* Destaque: a mesa de combate. */}
      <Reveal trigger="mount" delay={60} className="mt-8">
        <Link to="/player/vtt" className="vtt-launch group relative block overflow-hidden border border-violet-500/50 bg-neutral-950 px-6 py-7">
          <HudCorners color="#c4b5fd" />
          <span className="vtt-launch-scan" aria-hidden />
          <div className="relative flex items-center gap-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border border-violet-400/60 bg-violet-500/10 text-violet-200">
              <Swords size={28} strokeWidth={1.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-violet-300/80">Sistema de combate · online</p>
              <p className="font-title text-2xl font-bold text-white">Iniciar mesa de combate</p>
              <p className="font-body text-xs text-neutral-400">Mapa, tokens, iniciativa e ações por turno.</p>
            </div>
            <span className="hidden items-center gap-1 border border-violet-400/70 bg-violet-500/20 px-4 py-2 font-mono text-xs uppercase tracking-widest text-violet-100 transition-colors duration-300 group-hover:bg-violet-500/40 sm:flex">
              Entrar <ChevronRight size={14} />
            </span>
          </div>
        </Link>
      </Reveal>

      {/* Minha ficha. */}
      <Reveal trigger="mount" delay={100} className="mt-4">
        <Link to="/player/ficha" className="hud-tile group relative flex items-center gap-4 border border-neutral-700 bg-neutral-900/90 px-4 py-4" style={{ '--glow': '#d4d4d8' } as CSSProperties}>
          <HudCorners color="#d4d4d8" />
          <span className="font-mono text-[11px] tracking-widest text-neutral-600">00</span>
          <UserRound size={22} strokeWidth={1.5} className="text-neutral-300" />
          <span className="min-w-0 flex-1">
            <span className="text-silver block font-title font-semibold">Minha ficha</span>
            <span className="text-silver block font-body text-xs">Vinculada ao acesso de mestre.</span>
          </span>
          <ChevronRight size={16} className="text-neutral-400 transition-transform duration-300 group-hover:translate-x-0.5" />
        </Link>
      </Reveal>

      <Reveal trigger="mount" delay={140} className="mt-8">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">Gestão</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROSTER.map((item) => <Tile key={item.to} item={item} />)}
        </div>
      </Reveal>
    </div>
  )
}
