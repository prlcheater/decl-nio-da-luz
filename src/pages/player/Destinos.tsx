import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Lock } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { abrirCeu, type Astro, type Ceu, type Lugar } from '@/components/destinos/ceu'
import Voltar from '@/components/Voltar'

// O mapa da Terra é pesado (contornos dos países): só baixa depois que o céu já está na tela.
let terraPedido: ReturnType<typeof importarTerra> | null = null
const importarTerra = () => import('@/pages/player/MapaPlanetas')
/** Um pedido só, reaproveitado: pré-carga, toque e o lazy usam o mesmo. */
const baixarTerra = () => (terraPedido ??= importarTerra().catch((e) => { terraPedido = null; throw e }))
const TerraMap = lazy(() => baixarTerra().then((m) => ({ default: m.TerraMap })))

// 5.6: Destinos (substituiu o carrossel). O sistema solar numa tela só: a Terra no centro, a
// fenda ao lado e os outros mundos em volta, bloqueados.

interface Mundo extends Astro {
  nome: string
  /** x, y e raio na tela larga (1600 × 900) e na de celular em pé (390 × 1400). */
  larga: [number, number, number]
  alta: [number, number, number]
  /** Rótulo dos gigantes, que saem da tela: onde fica em cada uma. */
  rotulo?: [[number, number], [number, number]]
}
// Os maiores vêm primeiro, para ficarem atrás dos outros.
const MUNDOS: Mundo[] = [
  { id: 'jupiter', nome: 'Júpiter', tipo: 'gas', cores: ['#f6d9ad', '#c77f4c', '#5b2a1c'], semente: 4.2, giro: 0.045, inclina: 0.22, bloqueado: true, larga: [20, 190, 330], alta: [-6, 190, 160], rotulo: [[150, 262], [76, 226]] },
  { id: 'saturno', nome: 'Saturno', tipo: 'gas', cores: ['#fdeec2', '#cdb07a', '#6d5533'], semente: 9.1, giro: 0.05, inclina: -0.3, anel: [1.32, 2.25, 0.3, 0.42], bloqueado: true, larga: [1500, 790, 210], alta: [322, 1280, 96], rotulo: [[1470, 800], [308, 1283]] },
  { id: 'urano', nome: 'Urano', tipo: 'gas', cores: ['#e0f7fe', '#7dd3fc', '#2b7fa6'], semente: 2.7, giro: 0.05, inclina: 1.35, anel: [1.5, 1.66, 0.22, 1.25], bloqueado: true, larga: [1375, 215, 84], alta: [302, 935, 50] },
  { id: 'netuno', nome: 'Netuno', tipo: 'gas', cores: ['#93c5fd', '#3563e9', '#141f6b'], semente: 6.3, giro: 0.06, inclina: 0.45, bloqueado: true, larga: [185, 710, 80], alta: [92, 985, 48] },
  { id: 'venus', nome: 'Vênus', tipo: 'nuvem', cores: ['#fde68a', '#d99a2b', '#7a3d12'], semente: 1.4, giro: 0.04, inclina: 0.1, bloqueado: true, larga: [430, 590, 68], alta: [88, 455, 46] },
  { id: 'marte', nome: 'Marte', tipo: 'rocha', cores: ['#fba968', '#d8452f', '#5a1712'], semente: 3.6, giro: 0.06, inclina: 0.4, bloqueado: true, larga: [1150, 290, 54], alta: [308, 412, 38] },
  { id: 'europa', nome: 'Europa', tipo: 'gelo', cores: ['#eef6ff', '#a9c1dc', '#8a5340'], semente: 5.5, giro: 0.05, inclina: 0.1, bloqueado: true, larga: [455, 300, 36], alta: [196, 296, 26] },
  { id: 'mercurio', nome: 'Mercúrio', tipo: 'rocha', cores: ['#d9c7b4', '#8f7a68', '#3a2d27'], semente: 8.8, giro: 0.04, inclina: 0, bloqueado: true, larga: [640, 115, 30], alta: [308, 138, 22] },
  { id: 'terra', nome: 'Terra', tipo: 'terra', cores: ['#4ade80', '#0d9aa0', '#06364f'], semente: 2.2, giro: 0.05, inclina: 0.41, bloqueado: false, larga: [760, 470, 138], alta: [140, 705, 88] },
  { id: 'tita', nome: 'Titã', tipo: 'nuvem', cores: ['#ffd591', '#d98a2e', '#6e3a10'], semente: 7.4, giro: 0.04, inclina: 0.3, bloqueado: true, larga: [1205, 615, 34], alta: [112, 1185, 24] },
]
const FENDA: Record<'larga' | 'alta', [number, number, number]> = { larga: [965, 470, 65], alta: [282, 705, 41] }

/** Lugar de cada coisa no tamanho atual da tela. Em telas baixas ou em pé, o palco rola. */
function arrumar(w: number, h: number) {
  const alta = w < 720 && h > w * 0.9
  const larg = alta ? 390 : 1600, base = alta ? 1400 : 900
  const altura = Math.round(alta ? Math.max(h, (w / 390) * 1400) : Math.max(h, 540))
  // As posições esticam com a tela; o tamanho não, para planeta nenhum virar ovo.
  const u = Math.min(w / larg, altura / base)
  const por = ([x, y, r]: [number, number, number]): Lugar => ({ x: (x / larg) * w, y: (y / base) * altura, r: r * u })
  const lugares = Object.fromEntries(MUNDOS.map((m) => [m.id, por(alta ? m.alta : m.larga)]))
  // A fenda fica sempre colada à Terra, mesmo em tela muito larga.
  const fenda = por(FENDA[alta ? 'alta' : 'larga'])
  fenda.x = lugares.terra.x + Math.max((alta ? 142 : 205) * u, lugares.terra.r + 54)
  const rotulo = (m: Mundo) => { const r = m.rotulo?.[alta ? 1 : 0]; return r ? por([r[0], r[1], 0]) : null }
  return { w, altura, u, alta, lugares, fenda, rotulo }
}

/** Estrelas paradas em duas camadas; cada camada pisca só por opacidade. */
function Estrelas({ w, h, camada }: { w: number; h: number; camada: number }) {
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = tela.current!, c = el.getContext('2d')!
    el.width = w; el.height = h
    let s = 17 + camada * 101
    const sorte = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    const n = Math.round((w * h) / 5200)
    for (let i = 0; i < n; i++) {
      const brilho = sorte(), r = brilho > 0.965 ? 1.5 : brilho > 0.8 ? 0.9 : 0.55, x = sorte() * w, y = sorte() * h
      c.globalAlpha = 0.25 + brilho * 0.6
      c.fillStyle = ['#ffffff', '#cfe3ff', '#ffe9cf'][Math.floor(sorte() * 3)]
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
      if (r > 1.4) { c.globalAlpha = 0.3; c.fillRect(x - 5, y - 0.3, 10, 0.6); c.fillRect(x - 0.3, y - 5, 0.6, 10) }
    }
  }, [w, h, camada])
  return <canvas ref={tela} aria-hidden className={`d2-estrelas d2-estrelas-${camada} absolute inset-0 h-full w-full`} />
}

/** Anéis finos em volta do mundo; o tracejado gira devagar. */
function Orbita({ r, forte, inverso }: { r: number; forte: boolean; inverso: boolean }) {
  const d = r * 2 + (forte ? 74 : 40)
  // O giro fica num <svg> próprio: a placa de vídeo só roda a camada pronta, sem redesenhar.
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white" style={{ width: d, height: d }}>
    <svg viewBox="0 0 200 200" width={d} height={d} className="absolute inset-0 max-w-none" fill="none" stroke="currentColor">
      <circle cx="100" cy="100" r="98" strokeOpacity={forte ? 0.3 : 0.13} vectorEffect="non-scaling-stroke" />
    </svg>
    <svg viewBox="0 0 200 200" width={d} height={d} className="mapa-orrery-spin absolute inset-0 max-w-none" style={{ willChange: 'transform', animationDirection: inverso ? 'reverse' : undefined }} fill="none" stroke="currentColor">
        <circle cx="100" cy="100" r="92" strokeOpacity={forte ? 0.55 : 0.26} strokeDasharray="1 6" vectorEffect="non-scaling-stroke" />
        <path d="M100 2l2.6 2.6-2.6 2.6-2.6-2.6zM198 100l-2.6 2.6-2.6-2.6 2.6-2.6z" fill="currentColor" fillOpacity={forte ? 0.8 : 0.35} stroke="none" />
    </svg>
    </span>
  )
}

function Ceus({ aoAbrir, sair }: { aoAbrir: () => void; sair: string }) {
  const caixa = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const ceu = useRef<Ceu | null>(null)
  const [tam, setTam] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [semGl, setSemGl] = useState(false)
  const [negado, setNegado] = useState({ id: '', n: 0 })
  const [entrando, setEntrando] = useState(false)
  const p = useMemo(() => arrumar(tam.w, tam.h), [tam])
  const { terra } = p.lugares
  // Celular deitado: pouco espaço entre os mundos.
  const curto = !p.alta && p.w < 1100

  useLayoutEffect(() => {
    const el = caixa.current!
    const medir = () => setTam((a) => (a.w === el.clientWidth && a.h === el.clientHeight ? a : { w: el.clientWidth, h: el.clientHeight }))
    medir()
    const o = new ResizeObserver(medir)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  // Tela cheia: a página por trás não rola.
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [])
  useEffect(() => {
    ceu.current = abrirCeu(tela.current!, MUNDOS, caixa.current!)
    if (!ceu.current) setSemGl(true)
    return () => { ceu.current?.fechar(); ceu.current = null }
  }, [])
  useEffect(() => { ceu.current?.posicionar(p.w, p.altura, p.lugares, p.fenda) }, [p])
  // 6.0: o mapa já vem baixado do pré-carregamento do site; se não, baixa assim que o céu acabar de chegar.
  useEffect(() => {
    const espera = window.setTimeout(() => void baixarTerra().catch(() => {}), 800)
    return () => window.clearTimeout(espera)
  }, [])
  // Em pé, a tela já abre com a Terra no meio.
  useEffect(() => {
    if (p.alta) caixa.current!.scrollTop = terra.y - tam.h / 2
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.alta])

  const tocar = (m: Mundo) => {
    if (entrando) return
    if (m.bloqueado) { setNegado((a) => ({ id: m.id, n: a.n + 1 })); return }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { aoAbrir(); return }
    setEntrando(true)
    // Troca quando o mergulho acaba e o mapa já está baixado: sem quadro preto no meio.
    void Promise.all([new Promise((r) => window.setTimeout(r, 600)), baixarTerra().catch(() => {})]).then(aoAbrir)
  }

  return (
    <div ref={caixa} className="d2-fundo fixed inset-0 z-[90] overflow-y-auto overflow-x-hidden">
      <div className={'relative overflow-hidden ' + (entrando ? 'd2-entrando' : 'd2-chegando')} style={{ height: p.altura, transformOrigin: `${terra.x}px ${terra.y}px` }}>
        <div aria-hidden className="d2-nebulosa absolute inset-0" />
        <Estrelas w={p.w} h={p.altura} camada={1} />
        <Estrelas w={p.w} h={p.altura} camada={2} />
        {[1, 2, 3, 4].map((i) => <span key={i} aria-hidden className={`d2-cadente d2-cadente-${i}`} />)}

        {/* Radar centrado na Terra. */}
        <div aria-hidden className="pointer-events-none absolute" style={{ left: terra.x, top: terra.y, width: 0, height: 0 }}>
          <svg className="absolute max-w-none -translate-x-1/2 -translate-y-1/2" width={1500 * p.u} height={1500 * p.u} viewBox="-750 -750 1500 1500" fill="none" stroke="#dbe7ff">
            {[250, 400, 560, 740].map((r, i) => <circle key={r} r={r} strokeOpacity={0.1 - i * 0.017} strokeDasharray={i % 2 ? '2 9' : undefined} vectorEffect="non-scaling-stroke" />)}
            {Array.from({ length: 72 }, (_, i) => <path key={i} d={i % 6 ? 'M0-404V-412' : 'M0-400V-422'} transform={`rotate(${i * 5})`} strokeOpacity={i % 6 ? 0.12 : 0.26} vectorEffect="non-scaling-stroke" />)}
          </svg>
          <span className="d2-varredura absolute rounded-full" style={{ width: 1120 * p.u, height: 1120 * p.u, left: -560 * p.u, top: -560 * p.u }} />
          <span className="mapa-ping" style={{ width: 1300 * p.u }} />
          <span className="mapa-ping mapa-ping-2" style={{ width: 1300 * p.u }} />
        </div>

        <canvas ref={tela} data-testid="d2-ceu" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />

        {MUNDOS.map((m, i) => {
          const l = p.lugares[m.id], solto = p.rotulo(m), alvo = Math.max(l.r, 24), tremeu = negado.id === m.id
          return (
            <button key={m.id} type="button" onClick={() => tocar(m)} aria-disabled={m.bloqueado || undefined}
              aria-label={m.bloqueado ? `${m.nome}, destino bloqueado` : `Abrir o mapa da ${m.nome}`}
              onPointerEnter={() => { ceu.current?.focar(m.id); if (!m.bloqueado) void baixarTerra().catch(() => {}) }} onPointerLeave={() => ceu.current?.focar(null)}
              onFocus={() => ceu.current?.focar(m.id)} onBlur={() => ceu.current?.focar(null)}
              className={'d2-mundo absolute rounded-full outline-none ' + (m.bloqueado ? 'cursor-not-allowed' : 'cursor-pointer')}
              style={{ left: l.x - alvo, top: l.y - alvo, width: alvo * 2, height: alvo * 2, '--d2-cor': m.cores[0] } as CSSProperties}>
              {semGl && <span aria-hidden className="absolute rounded-full" style={{ inset: alvo - l.r, opacity: m.bloqueado ? 0.4 : 1, background: `radial-gradient(circle at 65% 35%, ${m.cores[0]}, ${m.cores[1]} 45%, ${m.cores[2]} 85%)` }} />}
              {!solto && <Orbita r={l.r} forte={!m.bloqueado} inverso={i % 2 === 0} />}
              <span className={'d2-rotulo pointer-events-none absolute flex -translate-x-1/2 flex-col items-center whitespace-nowrap text-center ' + (solto ? '-translate-y-1/2' : '')}
                style={solto ? { left: solto.x - l.x + alvo, top: solto.y - l.y + alvo } : { left: alvo, top: alvo + l.r + (m.bloqueado ? 24 : 42) }}>
                <span className={'font-title font-bold uppercase tracking-[0.16em] text-white ' + (m.bloqueado ? 'text-[13px] md:text-sm' : 'text-xl md:text-2xl')}>{m.nome}</span>
                {m.bloqueado
                  ? <span key={tremeu ? negado.n : 0} className={'mt-0.5 flex items-center gap-1.5 font-body text-xs text-neutral-300 ' + (tremeu ? 'd2-negado' : '')}><Lock size={12} aria-hidden /> {curto ? 'Bloqueado' : 'Destino bloqueado'}</span>
                  : <span className="mt-0.5 font-body text-sm text-[#86efac]">Abrir o mapa</span>}
              </span>
            </button>
          )
        })}
        {semGl && <span aria-hidden className="absolute w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_40px_12px_rgba(205,225,255,.7)]" style={{ left: p.fenda.x, top: p.fenda.y, height: p.fenda.r * 1.8 }} />}
        <p className="d2-rotulo pointer-events-none absolute -translate-y-1/2 font-title text-[13px] font-bold uppercase leading-tight tracking-[0.16em] text-white md:text-sm" style={{ left: p.fenda.x + p.fenda.r * 0.3 + 4, top: p.fenda.y + (curto ? 20 : 0) }}>Fenda<br />espacial</p>
        <h1 className="d2-rotulo pointer-events-none absolute right-4 top-6 font-title text-2xl font-bold tracking-tight text-white md:right-7 md:text-4xl">Destinos</h1>
      </div>

      <div className={'pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between p-4 transition-opacity duration-300 md:p-7 ' + (entrando ? 'opacity-0' : '')}>
        <Voltar sobre to={sair} className="pointer-events-auto" />
      </div>
    </div>
  )
}

export default function Destinos() {
  const { isMestre, loading } = useAuth()
  const [terra, setTerra] = useState(false)
  const abrir = useCallback(() => setTerra(true), [])
  const voltar = useCallback(() => setTerra(false), [])
  if (loading) return null
  return terra ? <Suspense fallback={<div className="d2-fundo fixed inset-0 z-[90]" />}><TerraMap onBack={voltar} isMestre={isMestre} /></Suspense> : <Ceus aoAbrir={abrir} sair={isMestre ? '/player/mestre' : '/player/painel'} />
}
