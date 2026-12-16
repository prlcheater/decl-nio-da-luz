import { useCallback, useEffect, useRef, useState } from 'react'
import { Circle, PenLine, Square, Trash2, X, Zap } from 'lucide-react'
import { supabase } from '@/lib/supabase'

// 3.5: caneta (rastro que some em 3 s, só por broadcast), formas do mestre
// (salvas em battle_drawings, com apagar) e reação (1x por rodada, aviso para todos).

type Rect = { x: number; y: number; w: number; h: number }
type Pt = [number, number]
type Stroke = { id: string; pts: Pt[]; color: string; done: boolean }
type Drawing = { id: string; shape: 'circulo' | 'retangulo'; x: number; y: number; w: number; h: number; color: string }
type Tool = 'caneta' | 'circulo' | 'retangulo'

const FADE_MS = 3000
const SEND_MS = 50
const MAX_PTS = 400
const MY_COLOR = '#c4b5fd'
const MASTER_COLOR = '#fbbf24'

export function VttPen({ battleId, isMaster, mapRect, hud }: { battleId: string; isMaster: boolean; mapRect: Rect; hud: string }) {
  const [active, setActive] = useState(false)
  const [tool, setTool] = useState<Tool>('caneta')
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [drawings, setDrawings] = useState<Drawing[]>([])
  const [draft, setDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const drawing = useRef<Stroke | null>(null)
  const lastSent = useRef(0)
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const finish = useCallback((id: string) => {
    setStrokes((prev) => prev.map((s) => (s.id === id ? { ...s, done: true } : s)))
    const old = timers.current.get(id)
    if (old) clearTimeout(old)
    timers.current.set(id, setTimeout(() => {
      timers.current.delete(id)
      setStrokes((prev) => prev.filter((s) => s.id !== id))
    }, FADE_MS))
  }, [])

  useEffect(() => {
    const all = timers.current
    return () => { all.forEach((t) => clearTimeout(t)); all.clear() }
  }, [])

  useEffect(() => {
    let alive = true
    supabase.from('battle_drawings').select('id, shape, x, y, w, h, color').eq('battle_session_id', battleId).order('created_at')
      .then(({ data }) => { if (alive) setDrawings((data as Drawing[] | null) ?? []) })
    const ch = supabase.channel('vtt-fx:' + battleId)
    ch.on('broadcast', { event: 'stroke' }, ({ payload }) => {
      const s = payload as Stroke
      if (!s?.id || !Array.isArray(s.pts)) return
      setStrokes((prev) => {
        const i = prev.findIndex((o) => o.id === s.id)
        if (i < 0) return [...prev, { ...s, done: false }]
        const next = prev.slice()
        next[i] = { ...s, done: false }
        return next
      })
      if (s.done) finish(s.id)
    })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_drawings', filter: 'battle_session_id=eq.' + battleId }, (p) => {
        if (p.eventType === 'DELETE') {
          const gone = (p.old as Partial<Drawing>).id
          setDrawings((prev) => prev.filter((d) => d.id !== gone))
        } else {
          const row = p.new as Drawing
          setDrawings((prev) => (prev.some((d) => d.id === row.id) ? prev.map((d) => (d.id === row.id ? row : d)) : [...prev, row]))
        }
      })
      .subscribe()
    chRef.current = ch
    return () => { alive = false; chRef.current = null; void supabase.removeChannel(ch) }
  }, [battleId, finish])

  const norm = (e: React.PointerEvent): Pt => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const px = e.clientX - box.left, py = e.clientY - box.top
    return [Math.round(((px - mapRect.x) / Math.max(1, mapRect.w)) * 1000) / 1000, Math.round(((py - mapRect.y) / Math.max(1, mapRect.h)) * 1000) / 1000]
  }
  const send = (s: Stroke) => void chRef.current?.send({ type: 'broadcast', event: 'stroke', payload: s })

  function onDown(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = norm(e)
    if (tool !== 'caneta') { setDraft({ x0: p[0], y0: p[1], x1: p[0], y1: p[1] }); return }
    const s: Stroke = { id: crypto.randomUUID(), pts: [p], color: isMaster ? MASTER_COLOR : MY_COLOR, done: false }
    drawing.current = s
    setStrokes((prev) => [...prev, s])
  }
  function onMove(e: React.PointerEvent) {
    const p = norm(e)
    if (draft) { setDraft((d) => (d ? { ...d, x1: p[0], y1: p[1] } : d)); return }
    const s = drawing.current
    if (!s || s.pts.length >= MAX_PTS) return
    const last = s.pts[s.pts.length - 1]
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.003) return
    s.pts = [...s.pts, p]
    setStrokes((prev) => prev.map((o) => (o.id === s.id ? { ...s } : o)))
    const now = performance.now()
    if (now - lastSent.current >= SEND_MS) { lastSent.current = now; send(s) }
  }
  async function onUp() {
    if (draft) {
      const d = draft
      setDraft(null)
      const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0)
      if (w < 0.01 && h < 0.01) return
      await supabase.from('battle_drawings').insert({ battle_session_id: battleId, shape: tool, x, y, w, h, color: MY_COLOR })
      return
    }
    const s = drawing.current
    drawing.current = null
    if (!s) return
    send({ ...s, done: true })
    finish(s.id)
  }

  const toPx = (x: number, y: number) => [mapRect.x + x * mapRect.w, mapRect.y + y * mapRect.h]
  const shapeEl = (d: { shape: string; x: number; y: number; w: number; h: number; color: string }, key: string) => {
    const [px, py] = toPx(d.x, d.y)
    const w = d.w * mapRect.w, h = d.h * mapRect.h
    const common = { stroke: d.color, strokeWidth: 2, strokeDasharray: '6 4', fill: d.color, fillOpacity: 0.12 }
    return d.shape === 'circulo'
      ? <ellipse key={key} cx={px + w / 2} cy={py + h / 2} rx={w / 2} ry={h / 2} {...common} />
      : <rect key={key} x={px} y={py} width={w} height={h} {...common} />
  }
  const draftShape = draft ? { shape: tool, x: Math.min(draft.x0, draft.x1), y: Math.min(draft.y0, draft.y1), w: Math.abs(draft.x1 - draft.x0), h: Math.abs(draft.y1 - draft.y0), color: MY_COLOR } : null

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-[15] h-full w-full" aria-hidden>
        {drawings.map((d) => shapeEl(d, d.id))}
        {draftShape && shapeEl(draftShape, 'draft')}
        {strokes.map((s) => (
          <polyline key={s.id} className={s.done ? 'vtt-stroke-fade' : undefined} points={s.pts.map(([x, y]) => toPx(x, y).join(',')).join(' ')}
            fill="none" stroke={s.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${s.color})` }} />
        ))}
      </svg>
      {/* Mestre: apagar cada forma (× no canto). */}
      {isMaster && drawings.map((d) => {
        const [px, py] = toPx(d.x + d.w, d.y)
        return (
          <button key={d.id} onClick={() => void supabase.from('battle_drawings').delete().eq('id', d.id)} title="Apagar forma" aria-label="Apagar forma"
            className="pointer-events-auto absolute z-[26] flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-neutral-700 bg-neutral-950/90 text-neutral-300 hover:text-white"
            style={{ left: px, top: py }}>
            <X size={13} />
          </button>
        )
      })}
      {active && (
        <div className="absolute inset-0 z-[25] cursor-crosshair touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => void onUp()} onPointerCancel={() => void onUp()} />
      )}
      {/* Centro do topo: botão da caneta (e ferramentas do mestre). */}
      <div className={'pointer-events-auto absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-full border p-0.5 short:top-1.5 ' + hud + ' ' + (active ? 'border-violet-400' : 'border-neutral-800')}>
        <button onClick={() => { setActive((v) => !v || tool !== 'caneta'); setTool('caneta') }} aria-pressed={active && tool === 'caneta'} title="Caneta: o rastro some em 3 s" aria-label="Caneta"
          className={'rounded-full p-2 transition-colors short:p-1.5 ' + (active && tool === 'caneta' ? 'bg-violet-500/25 text-white' : 'text-neutral-300 hover:text-white')}>
          <PenLine size={16} />
        </button>
        {isMaster && (
          <>
            <button onClick={() => { setActive((v) => !v || tool !== 'circulo'); setTool('circulo') }} aria-pressed={active && tool === 'circulo'} title="Círculo (fica até apagar)" aria-label="Círculo"
              className={'rounded-full p-2 transition-colors short:p-1.5 ' + (active && tool === 'circulo' ? 'bg-violet-500/25 text-white' : 'text-neutral-300 hover:text-white')}>
              <Circle size={16} />
            </button>
            <button onClick={() => { setActive((v) => !v || tool !== 'retangulo'); setTool('retangulo') }} aria-pressed={active && tool === 'retangulo'} title="Retângulo (fica até apagar)" aria-label="Retângulo"
              className={'rounded-full p-2 transition-colors short:p-1.5 ' + (active && tool === 'retangulo' ? 'bg-violet-500/25 text-white' : 'text-neutral-300 hover:text-white')}>
              <Square size={15} />
            </button>
            {drawings.length > 0 && (
              <button onClick={() => { if (window.confirm('Apagar todas as formas?')) void supabase.from('battle_drawings').delete().eq('battle_session_id', battleId) }} title="Apagar todas as formas" aria-label="Apagar todas as formas"
                className="rounded-full p-2 text-neutral-400 transition-colors hover:text-red-300 short:p-1.5">
                <Trash2 size={15} />
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}

/** Reações da rodada atual: quem já reagiu e o aviso grande para todos. */
export function useReactions(battleId: string | null, round: number, nameOf: (id: string) => string) {
  const [used, setUsed] = useState<Set<string>>(() => new Set())
  const [flash, setFlash] = useState<{ id: string; name: string } | null>(null)
  const nameRef = useRef(nameOf)
  nameRef.current = nameOf
  const roundRef = useRef(round)
  roundRef.current = round
  const seen = useRef(new Set<string>())

  const show = useCallback((participantId: string, r: number, key: string) => {
    if (r === roundRef.current) setUsed((prev) => new Set(prev).add(participantId))
    if (seen.current.has(key)) return
    seen.current.add(key)
    setFlash({ id: key, name: nameRef.current(participantId) })
  }, [])

  useEffect(() => {
    if (!battleId) return
    let alive = true
    supabase.from('battle_reactions').select('participant_id').eq('battle_session_id', battleId).eq('round_number', round)
      .then(({ data }) => { if (alive) setUsed(new Set(((data as { participant_id: string }[] | null) ?? []).map((r) => r.participant_id))) })
    return () => { alive = false }
  }, [battleId, round])

  useEffect(() => {
    if (!battleId) return
    const ch = supabase.channel('vtt-react:' + battleId)
    ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'battle_reactions', filter: 'battle_session_id=eq.' + battleId }, (p) => {
      const row = p.new as { participant_id: string; round_number: number }
      show(row.participant_id, row.round_number, `${row.participant_id}:${row.round_number}`)
    }).subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [battleId, show])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 3000)
    return () => clearTimeout(t)
  }, [flash])

  const react = useCallback(async (participantId: string): Promise<string | null> => {
    const { data, error } = await supabase.rpc('combat_react', { p_participant: participantId })
    if (error) return error.message
    const r = (data as { round?: number } | null)?.round ?? roundRef.current
    show(participantId, r, `${participantId}:${r}`)
    return null
  }, [show])

  return { used, flash, react }
}

export function ReactionFlash({ name }: { name: string }) {
  return (
    <div className="vtt-react-flash pointer-events-none fixed inset-x-0 top-1/3 z-[80] text-center" role="status">
      <p className="font-title text-4xl font-bold text-amber-200 short:text-3xl"><Zap size={30} className="mr-2 inline-block -translate-y-1 text-amber-300" />{name} está reagindo!</p>
    </div>
  )
}
