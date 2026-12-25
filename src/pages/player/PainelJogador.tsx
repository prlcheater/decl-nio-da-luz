import { Link, Navigate } from 'react-router-dom'
import { BarChart3, BookOpenText, ChevronRight, Clapperboard, Map as MapIcon, Gamepad2, Swords, Target, UserRound } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import MenuTile, { type MenuItem } from '@/components/MenuTile'
import { ordenar, useMenus } from '@/lib/menus'
import { Sair } from '@/components/Voltar'

// 5.12: na ordem que o mestre escolheu (esta é a padrão).
const ITEMS: MenuItem[] = [
  { to: '/player/ficha', label: 'Minha ficha', desc: 'Atributos, habilidades, itens e lore.', icon: UserRound, code: '01', color: '#d4d4d8', chave: 'ficha' },
  { to: '/player/navegador', label: 'Destinos', desc: 'Os mundos da jornada do Expresso.', icon: MapIcon, code: '02', color: '#67e8f9', chave: 'destinos' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas da mesa.', icon: BookOpenText, code: '03', color: '#fbbf24', chave: 'lores' },
  { to: '/player/metricas', label: 'Estatísticas', desc: 'Histórico dos combates.', icon: BarChart3, code: '04', color: '#86efac', chave: 'metricas' },
  { to: '/player/cinematicas', label: 'Cinemáticas', desc: 'As cenas que o mestre já revelou.', icon: Clapperboard, code: '05', color: '#c4b5fd', chave: 'cinematicas' },
  { to: '/player/objetivos', label: 'Objetivos', desc: 'O que a jornada pede de você.', icon: Target, code: '06', color: '#fbbf24', chave: 'objetivos' },
  { to: '/player/mini-jogos', label: 'Mini Jogos', desc: 'Partidas rápidas com a mesa.', icon: Gamepad2, code: '07', color: '#f87171', chave: 'mini-jogos' },
  { to: '/player/destinos-v3', label: 'Destinos v3', desc: 'Os mundos da jornada (teste).', icon: MapIcon, code: '08', color: '#67e8f9', chave: 'destinos3' },
]

// 3.3: menu do jogador (no estilo do console do mestre).
export default function PainelJogador() {
  const { isMestre, profile, signOut, loading } = useAuth()
  const menus = useMenus()
  if (loading || !menus.carregado) return null
  if (isMestre) return <Navigate to="/player/mestre" replace />

  return (
    <div className="character-sheet mx-auto max-w-3xl px-6 py-16">
      <Reveal trigger="mount" className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Terminal do elementalista</p>
          <h1 className="font-title font-bold text-3xl text-white">Área do Player</h1>
          <p className="mt-1 font-body text-sm text-neutral-500">Bem-vindo{profile ? `, ${profile.username}` : ''}.</p>
        </div>
        <Sair onClick={signOut} />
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
        {ordenar(ITEMS, menus.ordem).filter((i) => !i.chave || menus.visivel(i.chave)).map((item, n) => <MenuTile key={item.to} item={{ ...item, code: String(n + 1).padStart(2, '0') }} />)}
      </Reveal>
    </div>
  )
}
