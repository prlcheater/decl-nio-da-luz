import { useState, type CSSProperties } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeftRight, BarChart3, BookOpenText, Check, ChevronRight, Clapperboard, Map as MapIcon, Gamepad2, GripVertical, Swords, Target, UserRound } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import MenuTile, { type MenuItem } from '@/components/MenuTile'
import { Sair } from '@/components/Voltar'
import { ordenar, trocar, useMenus, type ChaveMenu } from '@/lib/menus'

// 5.9: Fichas junta Minha ficha, Elementalistas, NPCs e Inimigos. A chave dela mostra
// "Minha ficha" aos jogadores. Mini Jogos fica por último.
const ROSTER: MenuItem[] = [
  { to: '/player/mestre/fichas', label: 'Fichas', desc: 'Todas as fichas da mesa.', icon: UserRound, code: '01', color: '#a78bfa', chave: 'ficha' },
  { to: '/player/mestre/mapa', label: 'Destinos', desc: 'Planetas e setores da jornada.', icon: MapIcon, code: '02', color: '#67e8f9', chave: 'destinos' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas.', icon: BookOpenText, code: '03', color: '#f59e0b', chave: 'lores' },
  { to: '/player/metricas', label: 'Estatísticas', desc: 'Histórico dos combates.', icon: BarChart3, code: '04', color: '#86efac', chave: 'metricas' },
  { to: '/player/cinematicas', label: 'Cinemáticas', desc: 'Cadastrar e revelar ao vivo.', icon: Clapperboard, code: '05', color: '#c4b5fd', chave: 'cinematicas' },
  { to: '/player/objetivos', label: 'Objetivos', desc: 'Missão principal, secundárias e particulares.', icon: Target, code: '06', color: '#fbbf24', chave: 'objetivos' },
  { to: '/player/mini-jogos', label: 'Mini Jogos', desc: 'Partidas rápidas com a mesa.', icon: Gamepad2, code: '07', color: '#f87171', chave: 'mini-jogos' },
  { to: '/player/destinos-v3', label: 'Destinos v3', desc: 'Teste: imagens de fundo e setores pelo mestre.', icon: MapIcon, code: '08', color: '#67e8f9', chave: 'destinos3' },
]

export default function PainelMestre() {
  const { isMestre, profile, signOut } = useAuth()
  const menus = useMenus()
  // 5.12: reorganizar. Toque num bloco e depois noutro para trocar os dois de lugar (ou arraste no computador).
  const [arrumando, setArrumando] = useState(false)
  const [escolhido, setEscolhido] = useState<ChaveMenu | null>(null)
  const [arrastando, setArrastando] = useState<ChaveMenu | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const itens = ordenar(ROSTER, menus.ordem).map((item, n) => ({ ...item, code: String(n + 1).padStart(2, '0') }))
  const trocarCom = async (a: ChaveMenu, b: ChaveMenu) => {
    setEscolhido(null)
    if (a === b) return
    setErro(await menus.reordenar(trocar(menus.ordem, a, b)))
  }
  const tocar = (c: ChaveMenu) => { if (!escolhido) setEscolhido(c); else void trocarCom(escolhido, c) }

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
      <Reveal trigger="mount" delay={60} className="mt-8">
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
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Gestão</p>
          {menus.ordemOnline && (
            <button type="button" onClick={() => { setArrumando((v) => !v); setEscolhido(null); setErro(null) }} aria-pressed={arrumando}
              className={'flex min-h-9 items-center gap-1.5 border px-3 font-body text-xs transition-colors ' + (arrumando ? 'border-violet-400 bg-violet-500/20 text-white' : 'border-neutral-800 text-neutral-400 hover:text-white')}>
              {arrumando ? <><Check size={14} /> Pronto</> : <><ArrowLeftRight size={14} /> Reorganizar</>}
            </button>
          )}
        </div>
        <p className="mb-3 font-body text-xs text-neutral-500" role="status">
          {erro ? 'Não salvou a ordem: ' + erro
            : arrumando ? (escolhido ? 'Agora toque no bloco que vai trocar de lugar com ' + itens.find((i) => i.chave === escolhido)?.label + '.' : 'Toque num bloco e depois noutro para trocar os dois de lugar (no computador, pode arrastar). Os jogadores veem na mesma ordem.')
            : menus.online || !menus.carregado ? 'A chave no canto de cada bloco mostra ou esconde a área para os jogadores. Na de Fichas, vale para a "Minha ficha" deles.' : 'Para escolher o que os jogadores veem, rode o patch 46 no Supabase.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {itens.map((item) => !arrumando || !item.chave ? <MenuTile key={item.to} item={item} mestre /> : (
            <button key={item.to} type="button" draggable onClick={() => tocar(item.chave!)} aria-pressed={escolhido === item.chave}
              onDragStart={(e) => { setArrastando(item.chave!); e.dataTransfer.effectAllowed = 'move' }}
              onDragEnd={() => setArrastando(null)} onDragOver={(e) => { if (arrastando) e.preventDefault() }}
              onDrop={(e) => { e.preventDefault(); if (arrastando) void trocarCom(arrastando, item.chave!); setArrastando(null) }}
              className={'hud-tile relative flex min-w-0 cursor-grab items-center gap-4 border bg-neutral-900/90 px-4 py-4 text-left transition-[opacity,border-color] duration-200 active:cursor-grabbing ' +
                (escolhido === item.chave ? 'border-violet-400' : 'border-dashed border-neutral-700') + (arrastando === item.chave ? ' opacity-40' : '')}
              style={{ '--glow': item.color } as CSSProperties}>
              <span className="font-mono text-[12px] tracking-widest text-neutral-400">{item.code}</span>
              <item.icon size={22} strokeWidth={1.5} style={{ color: item.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-title font-semibold text-neutral-100">{item.label}</span>
                <span className="block truncate font-body text-xs text-neutral-500">{escolhido === item.chave ? 'Escolhido: toque em outro' : item.desc}</span>
              </span>
              <GripVertical size={18} className="shrink-0 text-neutral-500" aria-hidden />
            </button>
          ))}
        </div>
      </Reveal>
    </div>
  )
}
