import { Link, Navigate } from 'react-router-dom'
import { BarChart3, BookOpenText, ChevronRight, Clapperboard, Dices, Map as MapIcon, Gamepad2, Skull, Sparkles, Swords, UserRound, Users } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import MenuTile, { type MenuItem } from '@/components/MenuTile'
import { Sair } from '@/components/Voltar'
import Interruptor from '@/components/Interruptor'
import { useMenus } from '@/lib/menus'

// Gestão agrupada: quem está na mesa, quem enfrenta a mesa e o registro.
const ROSTER: MenuItem[] = [
  { to: '/player/ficha', label: 'Minha ficha', desc: 'Vinculada ao acesso de mestre.', icon: UserRound, code: '00', color: '#d4d4d8', chave: 'ficha' },
  { to: '/player/mestre/elementalistas', label: 'Elementalistas', desc: 'Fichas dos jogadores.', icon: Sparkles, code: '01', color: '#a78bfa' },
  { to: '/player/mestre/npcs', label: 'Personagens do Mundo', desc: 'NPCs com ficha completa.', icon: Users, code: '02', color: '#7dd3fc' },
  { to: '/player/mestre/inimigos', label: 'Inimigos', desc: 'Cadastro e instâncias.', icon: Skull, code: '03', color: '#f87171' },
  { to: '/player/mestre/dados', label: 'Central de Dados', desc: 'Rolagens da mesa.', icon: Dices, code: '04', color: '#fbbf24' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas.', icon: BookOpenText, code: '05', color: '#f59e0b', chave: 'lores' },
  { to: '/player/cinematicas', label: 'Cinemáticas', desc: 'Cadastrar e revelar ao vivo.', icon: Clapperboard, code: '06', color: '#c4b5fd' },
  { to: '/player/mestre/mapa', label: 'Destinos', desc: 'Planetas e setores da jornada.', icon: MapIcon, code: '07', color: '#67e8f9', chave: 'destinos' },
  { to: '/player/metricas', label: 'Estatísticas', desc: 'Histórico dos combates.', icon: BarChart3, code: '08', color: '#86efac', chave: 'metricas' },
  { to: '/player/mini-jogos', label: 'Mini Jogos', desc: 'Partidas rápidas com a mesa.', icon: Gamepad2, code: '09', color: '#f87171', chave: 'mini-jogos' },
]

export default function PainelMestre() {
  const { isMestre, profile, signOut } = useAuth()
  const menus = useMenus()

  if (!isMestre) return <Navigate to="/player" replace />

  return (
    <div className="character-sheet mx-auto max-w-3xl px-6 py-16">
      <Reveal trigger="mount" className="flex items-start justify-between">
        <div>
          <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Console do mestre</p>
          <h1 className="font-title font-bold text-3xl text-white">Área do Mestre</h1>
          <p className="mt-1 font-body text-sm text-neutral-500">Acesso de mestre{profile ? `, ${profile.username}` : ''}.</p>
        </div>
        <Sair onClick={signOut} />
      </Reveal>

      {/* Destaque: a mesa de combate. */}
      <Reveal trigger="mount" delay={60} className="relative mt-8">
        <Interruptor chave="vtt" nome="Mesa de combate" />
        <Link to="/player/vtt" className="vtt-launch group relative block overflow-hidden border border-violet-500/50 bg-neutral-950 px-6 py-7">
          <HudCorners color="#c4b5fd" />
          <span className="vtt-launch-scan" aria-hidden />
          <div className="relative flex items-center gap-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border border-violet-400/60 bg-violet-500/10 text-violet-200">
              <Swords size={28} strokeWidth={1.5} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-violet-300/80">Sistema de combate · online</p>
              <p className="font-title text-2xl font-bold text-white">Iniciar mesa de combate</p>
              <p className="font-body text-xs text-neutral-400">Mapa, tokens, iniciativa e ações por turno.</p>
            </div>
            <span className="hidden items-center gap-1 border border-violet-400/70 bg-violet-500/20 px-4 py-2 font-mono text-xs uppercase tracking-widest text-violet-100 transition-colors duration-300 group-hover:bg-violet-500/40 sm:flex">
              Entrar <ChevronRight size={14} />
            </span>
          </div>
        </Link>
      </Reveal>

      <Reveal trigger="mount" delay={140} className="mt-8">
        <p className="mb-3 font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Gestão</p>
        <p className="mb-3 font-body text-xs text-neutral-500">{menus.online || !menus.carregado ? 'A chave no canto de cada bloco mostra ou esconde a área para os jogadores. Sem chave: só o mestre usa.' : 'Para escolher o que os jogadores veem, rode o patch 46 no Supabase.'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROSTER.map((item) => <MenuTile key={item.to} item={item} mestre />)}
        </div>
      </Reveal>
    </div>
  )
}
