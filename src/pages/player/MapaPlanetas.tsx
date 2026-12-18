import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, X } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import SignalOrb from '@/components/SignalOrb'
import { ROADMAP } from '@/lib/gameData'
import { TERRA_COAST, TERRA_CONTOURS } from '@/lib/terraMap'
import { supabase } from '@/lib/supabase'

// 4.3: mapa de dentro do setor, baixado só quando alguém entra.
const SetorMapa = lazy(() => import('@/pages/player/SetorMapa'))
// Setores que já têm mapa próprio.
const COM_MAPA = ['zona']

// 3.7: Mapa. Carrossel dos planetas (mesma mecânica das Lores) e, ao abrir a
// Terra, o mapa planetário interativo. Por enquanto só o mestre vê; os outros
// destinos aparecem escurecidos com "?" até ganharem mapa.

type Planet = { order: number; place: string; gradient: [string, string]; unlocked: boolean }
const PLANETS: Planet[] = ROADMAP.map((r) => ({ order: r.order, place: r.place, gradient: r.gradient, unlocked: r.place === 'Terra' }))

// ---------- Mapa da Terra ----------

type Region = {
  id: string
  name: string
  color: string
  icon: 'cidade' | 'lab' | 'ruina' | 'escombros' | 'porto'
  x: number
  y: number
  r: number
}

// Coordenadas no plano do mapa (Alasca projetado; Denali em 820,430; a Última Cidade fica um pouco a leste, no centro do continente).
const REGIONS: Region[] = [
  { id: 'cidade', name: 'Última Cidade', color: '#e5e7eb', icon: 'cidade', x: 870, y: 410, r: 74 },
  { id: 'artefato', name: 'Limiar do Artefato', color: '#22d3ee', icon: 'lab', x: 770, y: 205, r: 62 },
  { id: 'zona', name: 'Zona Morta Americana', color: '#4ade80', icon: 'ruina', x: 540, y: 420, r: 84 },
  { id: 'nulo', name: 'Perímetro Nulo', color: '#a1a1aa', icon: 'escombros', x: 1240, y: 450, r: 64 },
  { id: 'meridiam', name: 'Complexo Meridiam', color: '#d6c4a1', icon: 'porto', x: 660, y: 680, r: 77 },
]
const LINKS: [string, string][] = [['cidade', 'artefato'], ['cidade', 'zona'], ['cidade', 'nulo'], ['cidade', 'meridiam'], ['artefato', 'nulo'], ['zona', 'meridiam']]
const byId = (id: string) => REGIONS.find((r) => r.id === id)!

function linkPath(a: Region, b: Region) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  const dx = b.x - a.x, dy = b.y - a.y
  return `M${a.x},${a.y} Q${mx - dy * 0.18},${my + dx * 0.18} ${b.x},${b.y}`
}

// Ícones em grade 24×24, traço 2 (estilo Tabler Icons, MIT). Frasco e âncora
// vêm do Tabler; prédio futurista e as duas ruínas foram desenhados no mesmo padrão.
const ICONS: Record<Region['icon'], string[]> = {
  // Torre futurista com antena e duas alas.
  cidade: ['M3 21h18', 'M10 21v-13l2 -4l2 4v13', 'M12 4v-2', 'M6 21v-8l4 -2', 'M18 21v-8l-4 -2', 'M12 11v.01', 'M12 15v.01'],
  // Tabler flask-2: laboratório.
  lab: ['M6.1 15h11.8', 'M14 3v7.342a6 6 0 0 1 1.318 10.658h-6.635a6 6 0 0 1 1.317 -10.66v-7.34h4', 'M9 3h6'],
  // Prédio com o topo partido e um anexo desabado.
  ruina: ['M3 21h18', 'M5 21v-13l2.5 2l2.5 -4l2 3l2 -2v14', 'M14 21v-6l3 1.5l2 -1.5v6', 'M8 13v.01', 'M11 13v.01', 'M8 17v.01', 'M11 17v.01'],
  // Muro rachado ao meio com escombros no chão.
  escombros: ['M3 21h18', 'M4 21v-12h6l-1.5 3l2 2l-1 2.5l1.5 4.5', 'M20 21v-12h-5l1.5 3.5l-2 2l1.5 6.5', 'M4 13h3', 'M17 13h3', 'M4 17h4', 'M17 17h3', 'M12 19l1 -1l1 1'],
  // Tabler anchor: porto.
  porto: ['M12 9v12m-8 -8a8 8 0 0 0 16 0m1 0h-2m-14 0h-2', 'M9 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'],
}

function RegionIcon({ r, on }: { r: Region; on: boolean }) {
  return (
    <g>
      <circle r={21} fill="#0b0c0d" fillOpacity={0.9} stroke={r.color} strokeOpacity={on ? 0.9 : 0.45} strokeWidth={0.8} />
      <g transform="scale(1.19) translate(-12 -12)" fill="none" stroke={r.color} strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round">
        {ICONS[r.icon].map((d) => <path key={d} d={d} />)}
      </g>
    </g>
  )
}

// 4.2: descrição + autor de cada setor, editáveis pelo mestre (tabela map_sectors).
type SectorLore = { description: string; author: string }
const DEFAULT_LORE: Record<string, SectorLore> = {
  cidade: { description: 'Último baluarte da humanidade, lar do que restou dela. Pessoas comuns ainda tentam levar a vida normalmente e, apesar de toda a dor causada pela ambição da raça humana, seguem sorrindo...', author: 'Vladlena Altair' },
  artefato: { description: 'Uma base de pesquisas avançadas construída na era dourada da Terra. Aqui fomos celebrados por maravilhas da tecnologia e por avanços da medicina e da computação. Perdida há muito tempo, ela guarda um artefato singular para a humanidade.', author: 'Clóvis Bray' },
  meridiam: { description: 'Um dos projetos mais lindos já construídos pelas nações: um porto integrado a um cosmódromo de lançamento espacial. Um dos pontos de chegada e saída da Terra mais lindos que já contemplei.', author: 'Isla Mikhailovna' },
  zona: { description: 'A maior cidade construída pela união russa, americana e canadense. Uma metrópole engolida pela vegetação após dois séculos de Matéria Negra, dominada pelo pior inimigo da humanidade.', author: 'Thea Morgan' },
  nulo: { description: '', author: '' },
}

function SectorCard({ sel, index, lore, canEdit, onSave, onEnter, onClose }: { sel: Region; index: number; lore: SectorLore; canEdit: boolean; onSave: (l: SectorLore) => Promise<string | null>; onEnter?: () => void; onClose: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(lore)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setDraft(lore); setEditing(false); setErr(null) }, [sel.id, lore])
  const save = async () => { setBusy(true); const e = await onSave(draft); setBusy(false); if (e) setErr(e); else setEditing(false) }
  return (
    <div key={sel.id} className="lore-open absolute bottom-24 left-7 right-7 border bg-neutral-950/95 p-5 sm:right-auto sm:w-96 md:bottom-auto md:top-[56%]" style={{ borderColor: sel.color + '66' }} role="dialog" aria-label={sel.name}>
      <HudCorners color={sel.color} />
      <button onClick={onClose} aria-label="Fechar" className="absolute right-2 top-2 text-neutral-500 hover:text-white"><X size={16} /></button>
      <p className="font-mono text-[12px] tracking-[0.3em]" style={{ color: sel.color }}>SETOR {String(index + 1).padStart(2, '0')} / {String(REGIONS.length).padStart(2, '0')}</p>
      <p className="mt-1 font-title text-xl font-bold uppercase tracking-wider text-white">{sel.name}</p>
      {editing ? (
        <div className="mt-3 space-y-2">
          <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={5} placeholder="Descrição do local"
            className="w-full resize-y border border-neutral-700 bg-neutral-900 p-2 font-body text-sm text-neutral-200 outline-none focus:border-neutral-500" />
          <input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} placeholder="Autor da frase"
            className="w-full border border-neutral-700 bg-neutral-900 p-2 font-body text-sm text-neutral-200 outline-none focus:border-neutral-500" />
          {err && <p className="font-body text-xs text-red-400">{err}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => { setDraft(lore); setEditing(false) }} className="px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white">Cancelar</button>
            <button onClick={save} disabled={busy} className="border px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-white disabled:opacity-50" style={{ borderColor: sel.color + '99' }}>{busy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      ) : (
        <>
          {lore.description
            ? <p className="mt-3 font-body text-sm leading-relaxed text-neutral-300">“{lore.description}”</p>
            : <p className="mt-3 font-body text-sm italic text-neutral-600">Sem registros deste local.</p>}
          {lore.author && <p className="mt-2 text-right font-mono text-[12px] tracking-[0.2em]" style={{ color: sel.color }}>— {lore.author}</p>}
          {onEnter && <button onClick={onEnter} className="mt-4 flex w-full items-center justify-center gap-1.5 border py-2 font-title text-sm font-bold text-white transition-colors hover:bg-white/10" style={{ borderColor: sel.color, background: sel.color + '1f' }}>Entrar no setor <ChevronRight size={16} /></button>}
          {canEdit && <button onClick={() => setEditing(true)} className="mt-3 flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-500 hover:text-white"><Pencil size={12} /> Editar</button>}
        </>
      )}
    </div>
  )
}

function TerraMap({ onBack, isMestre }: { onBack: () => void; isMestre: boolean }) {
  const [hover, setHover] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [picks, setPicks] = useState(0)
  const [inside, setInside] = useState<string | null>(null)
  const leave = useCallback(() => setInside(null), [])
  const [lore, setLore] = useState<Record<string, SectorLore>>(DEFAULT_LORE)
  const pick = (id: string) => { setSelected(id); setPicks((n) => n + 1) }

  useEffect(() => {
    supabase.from('map_sectors').select('id, description, author').like('id', 'terra:%').then(({ data }) => {
      if (!data?.length) return
      setLore((prev) => { const next = { ...prev }; for (const row of data) next[row.id.slice(6)] = { description: row.description, author: row.author }; return next })
    })
  }, [])
  const saveLore = async (id: string, l: SectorLore) => {
    const { error } = await supabase.from('map_sectors').upsert({ id: 'terra:' + id, description: l.description.trim(), author: l.author.trim(), updated_at: new Date().toISOString() })
    if (error) return 'Não foi possível salvar. O patch 33 já rodou no Supabase?'
    setLore((prev) => ({ ...prev, [id]: { description: l.description.trim(), author: l.author.trim() } }))
    return null
  }
  const terra = PLANETS.find((p) => p.place === 'Terra')!
  const sel = selected ? byId(selected) : null
  const focus = hover ?? selected

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inside) { if (selected) setSelected(null); else onBack() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, inside, onBack])

  // Tela cheia: a página por trás não rola enquanto o mapa está aberto.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  return (
    <div className="mapa-screen lore-open fixed inset-0 z-[100] overflow-hidden" role="dialog" aria-modal="true" aria-label="Mapa planetário da Terra">
      {/* Área do mapa. O SVG é estático (nada anima dentro dele), então é
          pintado uma vez só; o sonar pulsa em camadas HTML próprias, só com
          transform/opacity, que a GPU compõe sem repintar o resto. */}
      <div className="absolute inset-0">
        <span className="mapa-ping" aria-hidden />
        <span className="mapa-ping mapa-ping-2" aria-hidden />
        <svg viewBox="230 60 1200 840" className="absolute inset-0 h-full w-full" overflow="visible">
          <g transform="translate(820 450)" fill="none" stroke="#d4d4d8">
            {[120, 240, 360, 480].map((r) => <circle key={r} r={r} strokeOpacity={0.06} />)}
            <circle r={300} strokeOpacity={0.08} strokeDasharray="1 7" />
            <path d="M-560,0H560M0,-360V400" strokeOpacity={0.05} />
          </g>

          <defs>
            <pattern id="mapa-grid" width="40" height="40" patternUnits="userSpaceOnUse" x="300" y="120">
              <path d="M40 0H0V40" fill="none" stroke="#d4d4d8" strokeOpacity={0.045} strokeWidth={0.6} />
            </pattern>
          </defs>
          <rect x={-300} y={-200} width={2240} height={1260} fill="url(#mapa-grid)" aria-hidden />
          {/* 4.0.4: Alasca real (Natural Earth) e curvas de nível do relevo, gerados
              por script em src/lib/terraMap.ts. Fixo, embaixo de linhas e ícones. */}
          <g aria-hidden fill="none" stroke="#d4d4d8" strokeLinejoin="round">
            <path d={TERRA_COAST} fill="#a1a1aa" fillOpacity={0.035} strokeOpacity={0.16} strokeWidth={0.8} />
            {TERRA_CONTOURS.map((c, i) => <path key={i} d={c.d} strokeOpacity={c.index ? 0.11 : 0.055} strokeWidth={c.index ? 0.8 : 0.5} />)}
          </g>

          {LINKS.map(([a, b]) => {
            const on = focus === a || focus === b
            return <path key={a + b} d={linkPath(byId(a), byId(b))} fill="none" stroke="#d4d4d8" strokeOpacity={on ? 0.55 : 0.18} strokeWidth={on ? 2 : 1.5} strokeDasharray="2 8" strokeLinecap="round" />
          })}

          {REGIONS.map((r) => {
            const on = focus === r.id
            const dim = focus && !on
            return (
              <g key={r.id} className="mapa-region" opacity={dim ? 0.45 : 1}
                onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}
                onClick={() => pick(r.id)} role="button" tabIndex={0} aria-label={r.name}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(r.id) } }}>
                <g transform={`translate(${r.x} ${r.y})`} fill="none" stroke={r.color}>
                  <g key={selected === r.id ? 'pick' + picks : 'idle'} className={selected === r.id ? 'setor-pick' : undefined}>
                  <g className="setor-spin" style={{ animationDuration: `${40 + r.r * 0.4}s`, animationDirection: REGIONS.indexOf(r) % 2 ? 'reverse' : 'normal' }}>
                  <circle r={r.r * 0.72} fill={r.color} fillOpacity={on ? 0.08 : 0.03} strokeOpacity={on ? 0.8 : 0.4} strokeWidth={1.2} />
                  <circle r={r.r * 0.9} strokeOpacity={on ? 0.5 : 0.22} strokeDasharray="1 6" />
                  <circle r={r.r * 0.5} strokeOpacity={0.15} />
                  <path d={`M0 ${-r.r} V${-r.r * 0.78} M0 ${r.r} V${r.r * 0.78} M${-r.r} 0 H${-r.r * 0.78} M${r.r} 0 H${r.r * 0.78}`} strokeOpacity={on ? 0.7 : 0.35} />
                  {[0, 90, 180, 270].map((d) => <rect key={d} x={-3} y={-r.r * 0.72 - 3} width={6} height={6} fill={r.color} fillOpacity={on ? 0.9 : 0.5} stroke="none" transform={`rotate(${d}) rotate(45 0 ${-r.r * 0.72})`} />)}
                  </g>
                  </g>
                </g>
                <g transform={`translate(${r.x} ${r.y})`}><RegionIcon r={r} on={on} /></g>
                <text x={r.x} y={r.y + r.r * 0.85 + 34} textAnchor="middle" className="font-title" fontSize={21} fontWeight={700} fill="#fff" letterSpacing={2}>
                  {r.name.toUpperCase()}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* HUD */}
      <div className="pointer-events-none absolute inset-3 border border-white/[0.06]" />
      <div className="absolute left-7 top-6">
        <p className="font-title text-lg font-bold tracking-[0.2em] text-white">DECLÍNIO DA LUZ</p>
        <div className="mt-4 flex items-center gap-3">
          <span className="relative flex h-24 w-24 items-center justify-center" aria-hidden>
            <Orrery color={terra.gradient[0]} active />
            <SignalOrb state="listening" size={52} color={terra.gradient[1]} highlight={terra.gradient[0]} speed={1} intensity={1} sensitivity={2.5} followPointer={false} paused={false} ariaLabel="Terra" />
          </span>
          <div>
            <p className="font-title text-2xl font-bold tracking-[0.15em] text-white">TERRA</p>
            <p className="font-mono text-[12px] tracking-[0.3em]" style={{ color: terra.gradient[0] }}>/// PLANETA NATAL</p>
          </div>
        </div>
      </div>
      <div className="absolute right-7 top-6 flex flex-col items-end gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 border border-neutral-700 px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-300 transition-colors hover:bg-white/5 hover:text-white">
          <ArrowLeft size={14} /> Planetas
        </button>
        <p className="hidden font-mono text-[12px] tracking-[0.3em] text-neutral-500 sm:block">/// MAPA PLANETÁRIO · SISTEMA SOLAR</p>
      </div>

      <nav className="absolute left-7 top-[34%] hidden w-56 md:block" aria-label="Setores">
        <p className="mb-2 border-b border-white/10 pb-1 font-mono text-[12px] tracking-[0.35em] text-neutral-500">SETORES</p>
        <ul>
          {REGIONS.map((r, i) => {
            const on = focus === r.id
            return (
              <li key={r.id}>
                <button onClick={() => pick(r.id)} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}
                  className={'flex w-full items-center gap-2.5 py-1 text-left font-mono text-[12px] uppercase tracking-widest transition-colors ' + (on ? 'text-white' : 'text-neutral-400 hover:text-white')}>
                  <span className="block h-2.5 w-2.5 shrink-0 rotate-45 border" style={{ borderColor: r.color, background: on ? r.color : 'transparent' }} />
                  <span className="text-neutral-600">{String(i + 1).padStart(2, '0')}</span>
                  <span className="truncate">{r.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="absolute bottom-6 left-7 font-mono text-[12px] leading-relaxed tracking-[0.2em] text-neutral-500">
        <p>LAT. 63.1140° N</p><p>LON. 151.0078° W</p><p>ELEV. 712 m</p>
      </div>
      <div className="absolute bottom-6 right-7 flex items-center gap-3 font-mono text-[12px] tracking-[0.3em] text-neutral-500">
        <span className="relative block h-9 w-9 rounded-full border border-neutral-700" aria-hidden>
          <span className="mapa-orbit absolute inset-0"><span className="absolute -top-[3px] left-1/2 block h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-neutral-300" /></span>
          <span className="absolute inset-[11px] rounded-full bg-emerald-400/50" />
        </span>
        ÓRBITA DA TERRA
      </div>

      {sel && <SectorCard sel={sel} index={REGIONS.indexOf(sel)} lore={lore[sel.id] ?? { description: '', author: '' }} canEdit={isMestre} onSave={(l) => saveLore(sel.id, l)} onEnter={COM_MAPA.includes(sel.id) ? () => setInside(sel.id) : undefined} onClose={() => setSelected(null)} />}
      {inside && <Suspense fallback={null}><SetorMapa sector={'terra:' + inside} name={byId(inside).name} color={byId(inside).color} isMestre={isMestre} onBack={leave} /></Suspense>}
    </div>
  )
}

// ---------- Carrossel de planetas ----------

// 3.8: órrery geométrico em volta do planeta (estilo Destiny): anéis, estrela de
// linhas e marcadores. SVG estático; só o anel tracejado gira no card ativo.
function Orrery({ color, active }: { color: string; active: boolean }) {
  const pts = Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4 - Math.PI / 2; return [100 + 92 * Math.cos(t), 100 + 92 * Math.sin(t)] })
  const star = [0, 3, 6, 1, 4, 7, 2, 5].map((i) => pts[i].map((v) => v.toFixed(1)).join(',')).join(' ')
  return (
    <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <g fill="none" stroke={color} strokeWidth="0.6">
        <circle cx="100" cy="100" r="92" opacity="0.45" />
        <circle cx="100" cy="100" r="70" opacity="0.3" />
        <polygon points={star} opacity="0.22" />
        <path d="M100 2 V198 M2 100 H198" opacity="0.15" />
        <g className={active ? 'mapa-orrery-spin' : undefined} style={{ transformOrigin: '100px 100px' }}>
          <circle cx="100" cy="100" r="81" strokeDasharray="1 5" opacity="0.6" />
        </g>
      </g>
      <g fill={color}>
        {pts.filter((_, i) => i % 2 === 0).map(([x, y], i) => <rect key={i} x={x - 2} y={y - 2} width="4" height="4" transform={`rotate(45 ${x} ${y})`} opacity="0.7" />)}
      </g>
    </svg>
  )
}

// 3.9: sem card — planeta + órrery soltos sobre o fundo da página. O planeta é o
// SignalOrb (React Bits); só o destino em foco anima, os outros ficam pausados.
function PlanetCard({ p, active, onClick }: { p: Planet; active: boolean; onClick: () => void }) {
  const a = p.unlocked ? p.gradient[0] : '#52525b'
  return (
    <button type="button" onClick={onClick} aria-label={p.unlocked ? (active ? 'Abrir o mapa de ' + p.place : 'Ver ' + p.place) : 'Destino não determinado'}
      className="relative flex h-full w-full flex-col items-center justify-center text-center outline-none">
      <span className="font-mono text-[12px] tracking-[0.3em] text-neutral-500">DESTINO {String(p.order).padStart(2, '0')}</span>
      <span className="relative mt-4 flex h-60 w-60 items-center justify-center">
        <Orrery color={a} active={active} />
        <span className={p.unlocked ? '' : 'opacity-40 grayscale'}>
          <SignalOrb state="listening" size={120} color={p.unlocked ? p.gradient[1] : '#27272a'} highlight={p.unlocked ? p.gradient[0] : '#52525b'}
            speed={1} intensity={1} sensitivity={2.5} followPointer={active} paused={!active || !p.unlocked} ariaLabel={p.unlocked ? p.place : 'Destino não determinado'} />
        </span>
      </span>
      {p.unlocked ? (
        <>
          <p className="mt-5 font-title text-2xl font-bold tracking-[0.15em] text-white">{p.place.toUpperCase()}</p>
          <p className="font-mono text-[12px] tracking-[0.3em]" style={{ color: a }}>/// PLANETA NATAL</p>
          {active && <span className="mt-4 font-mono text-[12px] uppercase tracking-widest" style={{ color: a }}>Toque para abrir o mapa</span>}
        </>
      ) : (
        <p className="mt-5 font-mono text-[12px] uppercase tracking-[0.25em] text-neutral-500">Destino não determinado</p>
      )}
    </button>
  )
}

export default function MapaPlanetas() {
  const { isMestre, loading } = useAuth()
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const drag = useRef<number | null>(null)
  const swiped = useRef(false)
  const n = PLANETS.length
  const go = useCallback((d: number) => setIndex((i) => (i + d + n) % n), [n])
  const closeMap = useCallback(() => setOpen(null), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, open])

  if (loading) return null

  return (
    <div className="character-sheet flex min-h-[calc(100svh-4.5rem)] flex-col px-4 py-8 sm:px-10">
      {open === 'Terra' ? <TerraMap onBack={closeMap} isMestre={isMestre} /> : (
        <>
          <Link to={isMestre ? "/player/mestre" : "/player"} className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
            <ArrowLeft size={14} /> Voltar
          </Link>
          <Reveal trigger="mount">
            <p className="font-mono text-[12px] uppercase tracking-[0.35em] text-neutral-500">Expresso · Temporada 1</p>
            <h1 className="mt-2 font-title text-4xl font-bold tracking-tight text-white sm:text-5xl">Navegador</h1>
            <p className="mt-1 font-body text-sm text-neutral-500">Escolha um destino. Os outros se revelam ao longo da jornada.</p>
          </Reveal>

          <div className="relative flex flex-1 flex-col justify-center py-6"
            onPointerDown={(e) => { drag.current = e.clientX }}
            onPointerUp={(e) => {
              if (drag.current === null) return
              const dx = e.clientX - drag.current
              drag.current = null
              if (Math.abs(dx) > 40) { swiped.current = true; go(dx < 0 ? 1 : -1) }
            }}>
            <div className="carousel-fade relative mx-auto h-[27rem] w-full" style={{ perspective: '1200px' }}>
              {PLANETS.map((p, i) => {
                let off = i - index
                if (off > n / 2) off -= n
                if (off < -n / 2) off += n
                const abs = Math.abs(off)
                const style: CSSProperties = {
                  transform: `translateX(-50%) translateX(${off * 150}%) scale(${1 - Math.min(abs, 3) * 0.14}) rotateY(${off * -16}deg)`,
                  opacity: abs > 2 ? 0 : 1 - abs * 0.3,
                  zIndex: 10 - abs,
                  pointerEvents: abs > 2 ? 'none' : 'auto',
                  filter: abs ? 'saturate(0.6) brightness(0.8)' : undefined,
                }
                return (
                  <div key={p.place} className="lore-slot absolute left-1/2 top-0 h-full w-[16.5rem]" style={style} aria-hidden={abs > 2}>
                    <PlanetCard p={p} active={abs === 0} onClick={() => {
                      if (swiped.current) { swiped.current = false; return }
                      if (abs !== 0) go(off)
                      else if (p.unlocked) setOpen(p.place)
                    }} />
                  </div>
                )
              })}
            </div>

            <div className="mt-6 flex items-center justify-center gap-4">
              <button onClick={() => go(-1)} aria-label="Anterior" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronLeft size={16} /></button>
              <div className="flex">
                {PLANETS.map((p, i) => (
                  <button key={p.place} onClick={() => setIndex(i)} aria-label={'Ir para o destino ' + p.order} className="group flex items-center justify-center">
                    <span className={'block h-1.5 rounded-full transition-all duration-300 ' + (i === index ? 'w-6 bg-white' : 'w-1.5 bg-neutral-600 group-hover:bg-neutral-400')} />
                  </button>
                ))}
              </div>
              <button onClick={() => go(1)} aria-label="Próximo" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronRight size={16} /></button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
