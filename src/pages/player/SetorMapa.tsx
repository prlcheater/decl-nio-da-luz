import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Eye, EyeOff, MapPin, Pencil, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import HudCorners from '@/components/HudCorners'
import { SPOTS, VIEW, zonaCity } from '@/lib/zonaMap'

// 4.3: mapa de dentro de um setor (piloto: Zona Morta Americana). A cidade fica
// sob a névoa; o mestre decide, local por local, o que a mesa já sabe:
//   oculto → localizado (ícone e rota, névoa fechada) → explorado (névoa abre).
// O jogador só recebe do banco o que já descobriu (map_places_visible).

type Status = 'oculto' | 'localizado' | 'explorado'
type Place = { id: string; status: Status; name: string | null; icon: string | null; description: string | null; author: string | null }
type Draft = { name: string; description: string; author: string }

const STATUS: { id: Status; label: string; hint: string; icon: typeof Eye }[] = [
  { id: 'oculto', label: 'Oculto', hint: 'Os jogadores veem só "Região não explorada".', icon: EyeOff },
  { id: 'localizado', label: 'Localizado', hint: 'Os jogadores veem nome, ícone e rota. A névoa continua.', icon: MapPin },
  { id: 'explorado', label: 'Explorado', hint: 'A névoa abriu e os jogadores leem a descrição.', icon: Eye },
]
const UNKNOWN = 'Região não explorada'

// Tabler Icons (MIT), grade 24×24.
const ICONS: Record<string, string[]> = {
  trem: ['M21 13c0 -3.87 -3.37 -7 -10 -7h-8', 'M3 15h16a2 2 0 0 0 2 -2', 'M3 6v5h17.5', 'M3 11v4', 'M8 11v-5', 'M13 11v-4.5', 'M3 19h18'],
  hospital: ['M3 21l18 0', 'M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16', 'M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4', 'M10 9l4 0', 'M12 7l0 4'],
  comercio: ['M3 21l18 0', 'M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4', 'M5 21l0 -10.15', 'M19 21l0 -10.15', 'M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4'],
  estaleiro: ['M6 21h6', 'M9 21v-18l-6 6h18', 'M9 3l10 6', 'M17 9v4a2 2 0 1 1 -2 2'],
  oculto: ['M10.585 10.587a2 2 0 0 0 2.829 2.828', 'M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87', 'M3 3l18 18'],
}

// ---------- Névoa ----------

// Textura de nuvem que se repete sem emenda, gerada uma vez em um canvas.
let cloud: string | null = null
function cloudTexture() {
  if (cloud) return cloud
  const N = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const img = ctx.createImageData(N, N)
  const hash = (x: number, y: number, o: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + o * 74.7) * 43758.5453; return h - Math.floor(h) }
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, amp = 0.5
    for (let o = 0; o < 5; o++) {
      const cells = 3 << o
      const gx = (x / N) * cells, gy = (y / N) * cells, i = Math.floor(gx), j = Math.floor(gy), u = ease(gx - i), w = ease(gy - j)
      const h = (a: number, b: number) => hash(a % cells, b % cells, o)
      v += amp * ((h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w)
      amp /= 2
    }
    const k = (y * N + x) * 4
    img.data[k] = 176; img.data[k + 1] = 186; img.data[k + 2] = 184
    img.data[k + 3] = 255 * Math.min(1, Math.max(0, (v - 0.3) * 2.1))
  }
  ctx.putImageData(img, 0, 0)
  cloud = `url(${canvas.toDataURL()})`
  return cloud
}

/** Névoa com um buraco por local explorado. As nuvens andam só por transform. */
function Fog({ places, box }: { places: Place[]; box: { s: number; ox: number; oy: number } }) {
  const texture = useMemo(cloudTexture, [])
  const holes = places.filter((p) => SPOTS[p.id])
  const mask = holes.map((p, i) => {
    const s = SPOTS[p.id]
    return `radial-gradient(circle at ${box.ox + s.x * box.s}px ${box.oy + s.y * box.s}px, transparent calc(var(--fog-${i}) * 0.5), #000 var(--fog-${i}))`
  }).join(', ')
  const style: Record<string, string> = { maskImage: mask, WebkitMaskImage: mask }
  holes.forEach((p, i) => { style['--fog-' + i] = (p.status === 'explorado' ? SPOTS[p.id].open * box.s : 0) + 'px' })
  return (
    <div className="nevoa" style={style as CSSProperties} aria-hidden>
      <div className="nevoa-nuvem" style={{ backgroundImage: texture }} />
      <div className="nevoa-nuvem nevoa-nuvem-2" style={{ backgroundImage: texture }} />
    </div>
  )
}

// ---------- Card do local ----------

function PlaceCard({ place, index, total, color, isMestre, onStatus, onSave, onClose }: {
  place: Place; index: number; total: number; color: string; isMestre: boolean
  onStatus: (s: Status) => Promise<string | null>; onSave: (d: Draft) => Promise<string | null>; onClose: () => void
}) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const run = async (job: Promise<string | null>) => { setBusy(true); const e = await job; setBusy(false); setErr(e); return !e }
  const hidden = !isMestre && place.status === 'oculto'
  const field = 'w-full border border-neutral-700 bg-neutral-900 p-2 font-body text-sm text-neutral-200 outline-none focus:border-neutral-500'
  return (
    <div className="lore-open absolute bottom-6 left-4 right-4 z-10 max-h-[60dvh] overflow-y-auto border bg-neutral-950/95 p-5 sm:left-7 sm:right-auto sm:w-96 md:bottom-24" style={{ borderColor: color + '66' }} role="dialog" aria-label={place.name ?? UNKNOWN}>
      <HudCorners color={color} />
      <button onClick={onClose} aria-label="Fechar" className="absolute right-2 top-2 text-neutral-500 hover:text-white"><X size={16} /></button>
      <p className="font-mono text-[12px] tracking-[0.3em]" style={{ color }}>LOCAL {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</p>
      {draft ? (
        <div className="mt-3 space-y-2">
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label="Nome do local" placeholder="Nome do local" className={field} />
          <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={5} aria-label="Descrição do local" placeholder="Descrição do local" className={field + ' resize-y'} />
          <input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} aria-label="Autor da frase" placeholder="Autor da frase (opcional)" className={field} />
          <div className="flex justify-end gap-2">
            <button onClick={() => { setDraft(null); setErr(null) }} className="px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white">Cancelar</button>
            <button disabled={busy || !draft.name.trim()} onClick={async () => { if (await run(onSave(draft))) setDraft(null) }}
              className="border px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-white disabled:opacity-50" style={{ borderColor: color + '99' }}>{busy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1 pr-6 font-title text-xl font-bold uppercase tracking-wider text-white">{hidden ? UNKNOWN : place.name}</p>
          {hidden && <p className="mt-3 font-body text-sm text-neutral-400">A névoa cobre esta parte da cidade. Ninguém do grupo sabe o que há aqui.</p>}
          {!hidden && !isMestre && place.status === 'localizado' && <p className="mt-3 font-body text-sm text-neutral-400">Vocês sabem onde fica, mas ninguém do grupo esteve lá.</p>}
          {place.description && <p className="mt-3 whitespace-pre-line font-body text-sm leading-relaxed text-neutral-300">{place.description}</p>}
          {place.author && <p className="mt-2 text-right font-mono text-[12px] tracking-[0.2em]" style={{ color }}>— {place.author}</p>}
          {isMestre && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="grid grid-cols-3 gap-1" role="group" aria-label="O que os jogadores sabem">
                {STATUS.map((s) => {
                  const on = place.status === s.id
                  return (
                    <button key={s.id} disabled={busy || on} aria-pressed={on} onClick={() => void run(onStatus(s.id))}
                      className={'flex flex-col items-center justify-center gap-1 border py-2 font-body text-xs transition-colors ' + (on ? 'text-white' : 'border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white')}
                      style={on ? { borderColor: color, background: color + '1f' } : undefined}>
                      <s.icon size={16} /> {s.label}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 font-body text-xs text-neutral-400">{STATUS.find((s) => s.id === place.status)!.hint}</p>
              <button onClick={() => setDraft({ name: place.name ?? '', description: place.description ?? '', author: place.author ?? '' })} className="mt-2 flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white"><Pencil size={12} /> Editar textos</button>
            </div>
          )}
        </>
      )}
      {err && <p className="mt-2 font-body text-xs text-red-400" role="alert">{err}</p>}
    </div>
  )
}

// ---------- Mapa do setor ----------

/** Quebra o nome em linhas curtas (telas pequenas, com a letra ampliada). */
function wrap(text: string, max: number) {
  const lines: string[] = []
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1]
    if (last && (last + ' ' + word).length <= max) lines[lines.length - 1] = last + ' ' + word
    else lines.push(word)
  }
  return lines
}

const viewBox = `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`

export default function SetorMapa({ sector, name, color, isMestre, onBack }: { sector: string; name: string; color: string; isMestre: boolean; onBack: () => void }) {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [news, setNews] = useState<string | null>(null)
  const [box, setBox] = useState<{ s: number; ox: number; oy: number } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const known = useRef<Record<string, Status> | null>(null)
  const request = useRef(0)
  const city = useMemo(zonaCity, [])

  const load = useCallback(async () => {
    const mine = ++request.current
    const { data, error } = await supabase.rpc('map_places_visible', { p_sector: sector })
    if (mine !== request.current) return
    if (error) { setFailed(true); return }
    const rows = ((data as Place[] | null) ?? []).filter((p) => SPOTS[p.id])
    const before = known.current
    const fresh = before && !isMestre ? rows.find((p) => p.status !== 'oculto' && p.status !== before[p.id]) : undefined
    known.current = Object.fromEntries(rows.map((p) => [p.id, p.status]))
    if (fresh) setNews((fresh.status === 'explorado' ? 'Local explorado: ' : 'Local encontrado no mapa: ') + fresh.name)
    setFailed(false)
    setPlaces(rows)
  }, [sector, isMestre])

  // O aviso ao vivo não leva conteúdo: só manda cada tela buscar de novo o que pode ver.
  useEffect(() => {
    void load()
    const ch = supabase.channel('mapa-setor:' + sector).on('broadcast', { event: 'mudou' }, () => void load())
    ch.subscribe((status) => { if (status === 'SUBSCRIBED') void load() })
    channel.current = ch
    const onFocus = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onFocus)
    return () => { document.removeEventListener('visibilitychange', onFocus); channel.current = null; void supabase.removeChannel(ch) }
  }, [load, sector])

  useEffect(() => {
    if (!news) return
    const t = setTimeout(() => setNews(null), 6000)
    return () => clearTimeout(t)
  }, [news])

  // A mesma conta do SVG (recorte centralizado, sem cortar), para a névoa abrir no lugar certo.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => {
      const s = Math.min(el.clientWidth / VIEW.w, el.clientHeight / VIEW.h)
      setBox({ s, ox: (el.clientWidth - VIEW.w * s) / 2 - VIEW.x * s, oy: (el.clientHeight - VIEW.h * s) / 2 - VIEW.y * s })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (selected) setSelected(null); else onBack() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, onBack])

  const change = async (id: string, patch: Partial<Draft> & { status?: Status }) => {
    const { data, error } = await supabase.from('map_places').update({ ...patch, updated_at: new Date().toISOString() }).eq('sector', sector).eq('id', id).select('id')
    if (error || !data?.length) return 'Não foi possível salvar. Tente de novo.'
    void channel.current?.send({ type: 'broadcast', event: 'mudou', payload: {} })
    await load()
    return null
  }

  const list = places ?? []
  // No celular o mapa encolhe: a letra cresce na mesma medida para seguir legível.
  const zoom = box ? Math.min(1.6, Math.max(1, 0.8 / box.s)) : 1
  const focus = hover ?? selected
  const sel = list.find((p) => p.id === selected)
  const hoverProps = (id: string) => ({ onMouseEnter: () => setHover(id), onMouseLeave: () => setHover(null), onFocus: () => setHover(id), onBlur: () => setHover(null) })

  return (
    <div ref={root} className="setor-mapa fixed inset-0 z-[101] overflow-hidden" role="dialog" aria-modal="true" aria-label={'Mapa do setor ' + name}>
      <svg viewBox={viewBox} overflow="visible" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
        <path d={city.sea} fill="#0a1216" />
        <path d={city.buildings} fill="#33383a" stroke="#6b7375" strokeOpacity={0.5} strokeWidth={0.6} />
        <path d={city.ruins} stroke="#8b9395" strokeOpacity={0.5} strokeWidth={0.8} />
        <path d={city.streets} stroke="#d4d4d8" strokeOpacity={0.09} strokeWidth={1} />
        <path d={city.river} stroke="#14262d" strokeWidth={34} />
        <path d={city.river} stroke="#7dd3fc" strokeOpacity={0.12} strokeWidth={1} strokeDasharray="14 10" />
        <path d={city.avenues} stroke="#26292b" strokeWidth={7} />
        <path d={city.avenues} stroke="#d4d4d8" strokeOpacity={0.28} strokeWidth={0.8} />
        <path d={city.trees} fill="#2f6b45" fillOpacity={0.75} />
        <path d={city.rail} stroke="#a1a1aa" strokeOpacity={0.6} strokeWidth={9} strokeDasharray="1.5 6" />
        <path d={city.rail} stroke="#a1a1aa" strokeOpacity={0.6} strokeWidth={1.4} />
        <path d={city.coast} stroke="#a1a1aa" strokeOpacity={0.5} strokeWidth={1.4} />
        <path d={city.dock} fill="#14181a" stroke="#d4d4d8" strokeOpacity={0.6} strokeWidth={1.2} />
      </svg>

      {box && <Fog places={list} box={box} />}

      <svg viewBox={viewBox} overflow="visible" className="pointer-events-none absolute inset-0 h-full w-full">
        {list.map((p) => {
          const route = SPOTS[p.id].route
          if (!route || p.status === 'oculto') return null
          const on = focus === p.id
          return (
            <g key={p.id} fill="none" strokeLinejoin="round" strokeLinecap="round">
              <mask id={'rota-' + p.id} maskUnits="userSpaceOnUse" x={VIEW.x - 100} y={VIEW.y - 100} width={VIEW.w + 200} height={VIEW.h + 200}>
                <path d={route} pathLength={1} stroke="#fff" strokeWidth={12} className="rota-desenha" />
              </mask>
              <g mask={`url(#rota-${p.id})`}>
                <path d={route} stroke="#08090a" strokeOpacity={0.55} strokeWidth={7} />
                <path d={route} stroke={on ? '#fff' : color} strokeWidth={on ? 3.4 : 2.6} strokeDasharray="9 8" />
              </g>
            </g>
          )
        })}
        {list.map((p) => {
          const s = SPOTS[p.id]
          const on = focus === p.id
          const hidden = p.status === 'oculto'
          const c = hidden ? '#c4c8ca' : color
          const label = hidden ? UNKNOWN : p.name ?? ''
          const lines = zoom > 1.1 ? wrap(label, 17) : [label]
          const size = (hidden ? 15 : 19) * zoom
          const note = isMestre && hidden ? p.name : p.status === 'localizado' ? 'Localizado' : null
          const top = 38 + size
          return (
            <g key={p.id} className="setor-local" transform={`translate(${s.x} ${s.y})`} role="button" tabIndex={0} aria-label={isMestre && hidden ? `${p.name} (oculto)` : label}
              {...hoverProps(p.id)} onClick={() => setSelected(p.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(p.id) } }}>
              <circle r={44} fill="transparent" />
              <circle r={on || selected === p.id ? 33 : 30} fill="none" stroke={c} strokeOpacity={on ? 0.9 : 0.45} strokeDasharray={p.status === 'explorado' ? undefined : '3 6'} />
              <circle r={24} fill="#0b0c0d" fillOpacity={0.94} stroke={c} strokeOpacity={on ? 1 : 0.7} strokeWidth={1.2} />
              <g transform="scale(1.25) translate(-12 -12)" fill="none" stroke={c} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
                {(ICONS[hidden ? 'oculto' : p.icon ?? ''] ?? ICONS.oculto).map((d) => <path key={d} d={d} />)}
              </g>
              <g textAnchor="middle" stroke="#08090a" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
                <text className="font-title" fontSize={size} fontWeight={700} fill={hidden ? '#d4d4d8' : '#fff'} letterSpacing={1.2}>
                  {lines.map((l, i) => <tspan key={i} x={0} y={top + i * size * 1.1}>{l.toUpperCase()}</tspan>)}
                </text>
                {note && <text y={top + (lines.length - 1) * size * 1.1 + 20 * zoom} className="font-body" fontSize={15 * zoom} fill={c}>{note}</text>}
              </g>
            </g>
          )
        })}
      </svg>

      {/* HUD */}
      <div className="pointer-events-none absolute inset-3 border border-white/[0.08]" />
      <div className="setor-titulo pointer-events-none absolute left-0 top-0 max-w-[70%] py-6 pl-5 pr-16 sm:pl-7">
        <p className="font-mono text-[12px] tracking-[0.3em] text-neutral-300">TERRA /// SETOR</p>
        <h2 className="mt-1 font-title text-xl font-bold uppercase tracking-[0.1em] text-white sm:text-2xl">{name}</h2>
        {places && list.length > 0 && <p className="mt-1 font-body text-sm" style={{ color }}>{list.filter((p) => p.status === 'explorado').length} de {list.length} locais explorados</p>}
      </div>
      <button onClick={onBack} className="absolute right-5 top-6 flex items-center gap-1.5 border border-neutral-600 bg-neutral-950/80 px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-200 transition-colors hover:bg-neutral-900 hover:text-white sm:right-7">
        <ArrowLeft size={14} /> Terra
      </button>

      {failed && !places && (
        <div className="absolute left-1/2 top-1/2 w-72 -translate-x-1/2 -translate-y-1/2 border border-neutral-700 bg-neutral-950/95 p-5 text-center font-body text-sm text-neutral-300" role="alert">
          <p>{isMestre ? 'Não foi possível carregar os locais. O patch 34 já rodou no Supabase?' : 'Não foi possível carregar os locais deste setor.'}</p>
          <button onClick={() => void load()} className="mt-3 border border-neutral-600 px-3 py-1.5 text-white hover:bg-white/5">Tentar de novo</button>
        </div>
      )}
      {places && list.length === 0 && <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-neutral-950/95 p-5 font-body text-sm text-neutral-300">Este setor ainda não foi mapeado.</p>}

      <p className="sr-only" aria-live="polite">{news}</p>
      {news && <p aria-hidden className="lore-open pointer-events-none absolute inset-x-4 top-32 z-20 mx-auto w-fit border bg-neutral-950/95 px-5 py-3 text-center font-title text-sm font-bold text-white sm:top-8" style={{ borderColor: color }}>{news}</p>}

      {sel && <PlaceCard key={sel.id} place={sel} index={list.indexOf(sel)} total={list.length} color={color} isMestre={isMestre}
        onStatus={(status) => change(sel.id, { status })}
        onSave={(d) => change(sel.id, { name: d.name.trim(), description: d.description.trim(), author: d.author.trim() })}
        onClose={() => setSelected(null)} />}
    </div>
  )
}
