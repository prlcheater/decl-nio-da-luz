import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import SignalOrb from '@/components/SignalOrb'
import { ROADMAP } from '@/lib/gameData'

// 3.7: Mapa. Carrossel dos planetas (mesma mecânica das Lores) e, ao abrir a
// Terra, o mapa planetário interativo. Por enquanto só o mestre vê; os outros
// destinos aparecem escurecidos com "?" até ganharem mapa.

type Planet = { order: number; place: string; gradient: [string, string]; unlocked: boolean }
const PLANETS: Planet[] = ROADMAP.map((r) => ({ order: r.order, place: r.place, gradient: r.gradient, unlocked: r.place === 'Terra' }))

// ---------- Mapa da Terra ----------

type Region = {
  id: string
  name: string
  sub?: string
  color: string
  icon: 'cidade' | 'lab' | 'ruina' | 'escombros' | 'porto'
  x: number
  y: number
  r: number
}

// Coordenadas no viewBox (recorte 300..1360 × 120..840 do plano 1600×900).
const REGIONS: Region[] = [
  { id: 'cidade', name: 'Última Cidade', sub: 'Denali', color: '#e5e7eb', icon: 'cidade', x: 820, y: 430, r: 105 },
  { id: 'artefato', name: 'Limiar do Artefato', color: '#22d3ee', icon: 'lab', x: 560, y: 250, r: 88 },
  { id: 'zona', name: 'Zona Morta Americana', color: '#4ade80', icon: 'ruina', x: 520, y: 640, r: 120 },
  { id: 'nulo', name: 'Perímetro Nulo', color: '#a1a1aa', icon: 'escombros', x: 1110, y: 240, r: 92 },
  { id: 'meridiam', name: 'Complexo Meridiam', sub: 'Cosmódromo', color: '#fbbf24', icon: 'porto', x: 1130, y: 630, r: 110 },
]
const LINKS: [string, string][] = [['cidade', 'artefato'], ['cidade', 'zona'], ['cidade', 'nulo'], ['cidade', 'meridiam'], ['artefato', 'nulo'], ['zona', 'meridiam']]
const byId = (id: string) => REGIONS.find((r) => r.id === id)!

// 4.0.2: silhuetas de terreno bem esmaecidas sob os setores (como mapas de
// Destiny/VTT). Contornos irregulares determinísticos; SVG fixo, nada anima.
// Um terreno por setor. Tamanhos calculados para não se tocarem (folga de
// ~26 unidades) e ficarem dentro da zona segura do recorte (330..1330 × 150..810).
const LANDS: [number, number, number, number, number][] = [
  [820, 440, 150, 120, 9], [560, 265, 156, 108, 2], [520, 630, 153, 112, 5], [1110, 265, 117, 81, 13], [1130, 630, 156, 114, 19],
]
function landPath(cx: number, cy: number, rx: number, ry: number, seed: number, k = 1) {
  const N = 96
  let h = seed * 9301 + 49297
  const rnd = () => ((h = (h * 9301 + 49297) % 233280) / 233280)
  const raw = Array.from({ length: N }, () => rnd())
  // ruído suavizado (litoral) + duas ondas lentas (forma do continente)
  const sm = raw.map((_, i) => { let s = 0; for (let j = -3; j <= 3; j++) s += raw[(i + j + N) % N]; return s / 7 - 0.5 })
  let d = ''
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2
    const w = 1 + 0.12 * Math.sin(2 * t + seed) + 0.07 * Math.sin(3 * t + seed * 1.9) + 0.4 * sm[i] + 0.03 * (raw[i] - 0.5)
    const x = cx + Math.cos(t) * rx * k * w, y = cy + Math.sin(t) * ry * k * w
    d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1)
  }
  return d + 'Z'
}
const TERRAIN = LANDS.map(([x, y, rx, ry, s]) => ({ shape: landPath(x, y, rx, ry, s), rings: [0.72, 0.46].map((k) => landPath(x + 6, y - 4, rx, ry, s + 0.5, k)) }))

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
      <circle r={30} fill="#0b0c0d" fillOpacity={0.9} stroke={r.color} strokeOpacity={on ? 0.9 : 0.45} strokeWidth={0.8} />
      <g transform="scale(1.7) translate(-12 -12)" fill="none" stroke={r.color} strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round">
        {ICONS[r.icon].map((d) => <path key={d} d={d} />)}
      </g>
    </g>
  )
}

function TerraMap({ onBack }: { onBack: () => void }) {
  const [hover, setHover] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const terra = PLANETS.find((p) => p.place === 'Terra')!
  const sel = selected ? byId(selected) : null
  const focus = hover ?? selected

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (selected) setSelected(null); else onBack() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, onBack])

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
      <div className="absolute inset-x-4 bottom-14 top-28 md:bottom-16 md:left-72 md:right-10 md:top-24">
        <span className="mapa-ping" aria-hidden />
        <span className="mapa-ping mapa-ping-2" aria-hidden />
        <svg viewBox="300 120 1060 720" className="absolute inset-0 h-full w-full">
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
          <rect x={300} y={120} width={1060} height={720} fill="url(#mapa-grid)" aria-hidden />
          <g aria-hidden strokeLinejoin="round">
            {TERRAIN.map((l, i) => (
              <g key={i}>
                <path d={l.shape} fill="#a1a1aa" fillOpacity={0.03} stroke="#d4d4d8" strokeOpacity={0.07} strokeWidth={0.8} />
                {l.rings.map((d, j) => <path key={j} d={d} fill="none" stroke="#d4d4d8" strokeOpacity={0.04} strokeWidth={0.7} strokeDasharray={j ? '2 5' : undefined} />)}
              </g>
            ))}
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
                onClick={() => setSelected(r.id)} role="button" tabIndex={0} aria-label={r.name}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(r.id) } }}>
                <g transform={`translate(${r.x} ${r.y})`} fill="none" stroke={r.color}>
                  <circle r={r.r * 0.72} fill={r.color} fillOpacity={on ? 0.08 : 0.03} strokeOpacity={on ? 0.8 : 0.4} strokeWidth={1.2} />
                  <circle r={r.r * 0.9} strokeOpacity={on ? 0.5 : 0.22} strokeDasharray="1 6" />
                  <circle r={r.r * 0.5} strokeOpacity={0.15} />
                  <path d={`M0 ${-r.r} V${-r.r * 0.78} M0 ${r.r} V${r.r * 0.78} M${-r.r} 0 H${-r.r * 0.78} M${r.r} 0 H${r.r * 0.78}`} strokeOpacity={on ? 0.7 : 0.35} />
                  {[0, 90, 180, 270].map((d) => <rect key={d} x={-3} y={-r.r * 0.72 - 3} width={6} height={6} fill={r.color} fillOpacity={on ? 0.9 : 0.5} stroke="none" transform={`rotate(${d}) rotate(45 0 ${-r.r * 0.72})`} />)}
                </g>
                <g transform={`translate(${r.x} ${r.y})`}><RegionIcon r={r} on={on} /></g>
                <text x={r.x} y={r.y + r.r * 0.85 + 34} textAnchor="middle" className="font-title" fontSize={21} fontWeight={700} fill="#fff" letterSpacing={2}>
                  {r.name.toUpperCase()}
                </text>
                {r.sub && <text x={r.x} y={r.y + r.r * 0.85 + 58} textAnchor="middle" className="font-mono" fontSize={14} fill={r.color} letterSpacing={3}>/// {r.sub.toUpperCase()}</text>}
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
                <button onClick={() => setSelected(r.id)} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}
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

      {sel && (
        <div className="lore-open absolute bottom-24 left-7 right-7 border sm:right-auto sm:w-60 md:bottom-auto md:top-[62%] bg-neutral-950/95 p-5" style={{ borderColor: sel.color + '66' }} role="dialog" aria-label={sel.name}>
          <HudCorners color={sel.color} />
          <button onClick={() => setSelected(null)} aria-label="Fechar" className="absolute right-2 top-2 text-neutral-500 hover:text-white"><X size={16} /></button>
          <p className="font-mono text-[12px] tracking-[0.3em]" style={{ color: sel.color }}>SETOR {String(REGIONS.indexOf(sel) + 1).padStart(2, '0')} / {String(REGIONS.length).padStart(2, '0')}</p>
          <p className="mt-1 font-title text-xl font-bold uppercase tracking-wider text-white">{sel.name}</p>
          {sel.sub && <p className="font-mono text-[12px] tracking-[0.3em] text-neutral-400">/// {sel.sub.toUpperCase()}</p>}
          <p className="mt-3 font-mono text-[12px] tracking-widest text-neutral-500">TERRA · PLANETA NATAL</p>
        </div>
      )}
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
  if (!isMestre) return <Navigate to="/player" replace />

  return (
    <div className={'character-sheet mx-auto max-w-[96rem] px-4 py-14 sm:px-10 sm:py-20'}>
      {open === 'Terra' ? <TerraMap onBack={closeMap} /> : (
        <>
          <Link to="/player/mestre" className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
            <ArrowLeft size={14} /> Voltar
          </Link>
          <Reveal trigger="mount">
            <p className="font-mono text-[12px] uppercase tracking-[0.35em] text-neutral-500">Expresso · Temporada 1</p>
            <h1 className="mt-2 font-title text-4xl font-bold tracking-tight text-white sm:text-5xl">Navegador</h1>
            <p className="mt-1 font-body text-sm text-neutral-500">Escolha um destino. Os outros se revelam ao longo da jornada.</p>
          </Reveal>

          <div className="relative mt-10"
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
