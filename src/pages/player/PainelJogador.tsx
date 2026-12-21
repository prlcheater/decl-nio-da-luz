import { useEffect, useState, type CSSProperties } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { BarChart3, BookOpenText, ChevronRight, Map as MapIcon, LogOut, Swords, TreePine, UserRound, type LucideIcon } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import { NAVEGADOR_ABERTO } from '@/lib/setores'

type Item = { to: string; label: string; desc: string; icon: LucideIcon; code: string; color: string }

const ITEMS: Item[] = [
  { to: '/player/ficha', label: 'Minha ficha', desc: 'Atributos, habilidades, itens e lore.', icon: UserRound, code: '01', color: '#d4d4d8' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas da mesa.', icon: BookOpenText, code: '02', color: '#fbbf24' },
  { to: '/player/metricas', label: 'Estatísticas', desc: 'Histórico dos combates.', icon: BarChart3, code: '03', color: '#86efac' },
  ...(NAVEGADOR_ABERTO ? [{ to: '/player/navegador', label: 'Destinos', desc: 'Os mundos da jornada do Expresso.', icon: MapIcon, code: '04', color: '#67e8f9' }] : []),
]

/** false: o Declínio do Natal não aparece para os jogadores nem com partida aberta. true: aparece enquanto houver uma. */
const NATAL_NO_MENU: boolean = false
const NATAL: Item = { to: '/player/natal', label: 'Declínio do Natal', desc: 'A partida está aberta. Entre!', icon: TreePine, code: '25', color: '#f87171' }

function Tile({ item }: { item: Item }) {
  return (
    <Link to={item.to} className="hud-tile group relative flex items-center gap-4 border border-neutral-800 bg-neutral-900/90 px-4 py-4 transition-colors duration-300"
      style={{ '--glow': item.color } as CSSProperties}>
      <HudCorners color={item.color} />
      <span className="font-mono text-[12px] tracking-widest text-neutral-400">{item.code}</span>
      <item.icon size={22} strokeWidth={1.5} style={{ color: item.color }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-title font-semibold text-neutral-100">{item.label}</span>
        <span className="block truncate font-body text-xs text-neutral-500">{item.desc}</span>
      </span>
      <ChevronRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" style={{ color: item.color }} />
    </Link>
  )
}

// 3.3: menu do jogador (no estilo do console do mestre).
export default function PainelJogador() {
  const { isMestre, profile, signOut, loading } = useAuth()
  const [natal, setNatal] = useState(false)
  // Especial de Natal: só aparece enquanto o mestre estiver com uma partida aberta.
  useEffect(() => {
    if (!NATAL_NO_MENU || loading || isMestre) return
    const ver = () => { void supabase.from('natal_jogos').select('id').eq('status', 'jogando').limit(1).then(({ data }) => setNatal(!!data?.length)) }
    ver()
    const canal = supabase.channel('natal-aviso').on('postgres_changes', { event: '*', schema: 'public', table: 'natal_jogos' }, ver).subscribe()
    return () => { void supabase.removeChannel(canal) }
  }, [loading, isMestre])
  if (loading) return null
  if (isMestre) return <Navigate to="/player/mestre" replace />

  return (
    <div className="character-sheet mx-auto max-w-3xl px-6 py-16">
      <Reveal trigger="mount" className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Terminal do elementalista</p>
          <h1 className="font-title font-bold text-3xl text-white">Área do Player</h1>
          <p className="mt-1 font-body text-sm text-neutral-500">Bem-vindo{profile ? `, ${profile.username}` : ''}.</p>
        </div>
        <button onClick={signOut} className="flex items-center gap-1.5 font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-neutral-300">
          <LogOut size={14} strokeWidth={1.75} />
          Sair
        </button>
      </Reveal>

      <Reveal trigger="mount" delay={60} className="mt-8">
        <Link to="/player/vtt" className="vtt-launch group relative block overflow-hidden border border-violet-500/50 bg-neutral-950 px-6 py-7">
          <HudCorners color="#c4b5fd" />
          <span className="vtt-launch-scan" aria-hidden />
          <div className="relative flex items-center gap-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border border-violet-400/60 bg-violet-500/10 text-violet-200">
              <Swords size={28} strokeWidth={1.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-violet-300/80">Sistema de combate</p>
              <p className="font-title text-2xl font-bold text-white">Mesa de combate</p>
              <p className="font-body text-xs text-neutral-400">Entre quando o mestre abrir o combate.</p>
            </div>
            <span className="hidden items-center gap-1 border border-violet-400/70 bg-violet-500/20 px-4 py-2 font-mono text-xs uppercase tracking-widest text-violet-100 transition-colors duration-300 group-hover:bg-violet-500/40 sm:flex">
              Entrar <ChevronRight size={14} />
            </span>
          </div>
        </Link>
      </Reveal>

      <Reveal trigger="mount" delay={120} className="mt-6 grid gap-3 sm:grid-cols-2">
        {natal && <Tile item={NATAL} />}
        {ITEMS.map((item) => <Tile key={item.to} item={item} />)}
      </Reveal>
    </div>
  )
}
