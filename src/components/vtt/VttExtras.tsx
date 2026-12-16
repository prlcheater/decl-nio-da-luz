import { useCallback, useEffect, useRef, useState } from 'react'
import { PenLine, Zap } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { elementInfo } from '@/components/vtt/VttFx'

// 3.5: caneta (rastro que some em 3 s, só por broadcast) e reação (1x por rodada, aviso para todos).

type Rect = { x: number; y: number; w: number; h: number }
type Pt = [number, number]
type Stroke = { id: string; pts: Pt[]; color: string; done: boolean }

const FADE_MS = 3000
const SEND_MS = 50
const MAX_PTS = 400
const MY_COLOR = '#c4b5fd'
const MASTER_COLOR = '#fbbf24'

export function VttPen({ battleId, isMaster, userId, mapRect, hud }: { battleId: string; isMaster: boolean; userId: string | null; mapRect: Rect; hud: string }) {
  const [active, setActive] = useState(false)
  // Cor da caneta: a do elemento da ficha de quem está logado (mestre também tem ficha).
  // Sem ficha ou sem elemento: dourado para o mestre, lilás para o jogador.
  const [penColor, setPenColor] = useState(isMaster ? MASTER_COLOR : MY_COLOR)
  useEffect(() => {
    if (!userId) return
    let alive = true
    supabase.from('characters').select('elements(name)').eq('user_id', userId).eq('status', 'active').limit(1).maybeSingle().then(({ data }) => {
      const name = (data as { elements: { name: string } | null } | null)?.elements?.name
      if (alive && name) setPenColor(elementInfo(name).colors[0])
    })
    return () => { alive = false }
  }, [userId])
  const [strokes, setStrokes] = useState<Stroke[]>([])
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

  // Esc sai da caneta e volta ao normal.
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setActive(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  useEffect(() => {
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
    }).subscribe()
    chRef.current = ch
    return () => { chRef.current = null; void supabase.removeChannel(ch) }
  }, [battleId, finish])

  const norm = (e: React.PointerEvent): Pt => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const px = e.clientX - box.left, py = e.clientY - box.top
    return [Math.round(((px - mapRect.x) / Math.max(1, mapRect.w)) * 1000) / 1000, Math.round(((py - mapRect.y) / Math.max(1, mapRect.h)) * 1000) / 1000]
  }
  const send = (s: Stroke) => void chRef.current?.send({ type: 'broadcast', event: 'stroke', payload: s })

  function onDown(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const s: Stroke = { id: crypto.randomUUID(), pts: [norm(e)], color: penColor, done: false }
    drawing.current = s
    setStrokes((prev) => [...prev, s])
  }
  function onMove(e: React.PointerEvent) {
    const s = drawing.current
    if (!s || s.pts.length >= MAX_PTS) return
    const p = norm(e)
    const last = s.pts[s.pts.length - 1]
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.003) return
    s.pts = [...s.pts, p]
    setStrokes((prev) => prev.map((o) => (o.id === s.id ? { ...s } : o)))
    const now = performance.now()
    if (now - lastSent.current >= SEND_MS) { lastSent.current = now; send(s) }
  }
  function onUp() {
    const s = drawing.current
    drawing.current = null
    if (!s) return
    send({ ...s, done: true })
    finish(s.id)
  }

  const toPx = (x: number, y: number) => [mapRect.x + x * mapRect.w, mapRect.y + y * mapRect.h]

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-[15] h-full w-full" aria-hidden>
        {strokes.map((s) => (
          <polyline key={s.id} className={s.done ? 'vtt-stroke-fade' : undefined} points={s.pts.map(([x, y]) => toPx(x, y).join(',')).join(' ')}
            fill="none" stroke={s.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${s.color})` }} />
        ))}
      </svg>
      {active && (
        <div className="absolute inset-0 z-[25] cursor-crosshair touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      )}
      {/* Centro do topo: botão da caneta (Esc sai). */}
      <button onClick={() => setActive((v) => !v)} aria-pressed={active} title={active ? 'Caneta ligada · Esc para sair' : 'Caneta: o rastro some em 3 s'} aria-label="Caneta"
        className={'pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full border p-2 transition-colors short:top-1.5 short:p-1.5 ' + hud + ' ' + (active ? 'border-violet-400 bg-violet-500/25 text-white' : 'border-neutral-800 text-neutral-300 hover:text-white')}>
        <PenLine size={16} />
      </button>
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
