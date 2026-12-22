import { useCallback, useEffect, useRef, useState } from 'react'
import { PenLine } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { elementInfo } from '@/components/vtt/VttFx'
import { tocarSomSuprema } from '@/lib/somSuprema'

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

/** Raio da reação: cheio e de pontas retas. */
export function BoltIcon({ size = 16, className }: { size?: number; className?: string }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="currentColor" aria-hidden><path d="M14.5 1 5 13.6h5.6L8.6 23 19 9.6h-5.9z" /></svg>
}

/** `seq` e `closed` vêm do patch 38. */
type ReactionRow = { participant_id: string; round_number: number; slot: number; turn_index: number | null; basic_used: boolean; ability_used: boolean; seq?: number; closed?: boolean; bonus?: boolean }
const reactionKey = (r: ReactionRow) => `${r.participant_id}:${r.round_number}:${r.slot}`
type ReactionBonus = { participant_id: string; extra: number; until_round: number }

/** 5.11 (patch 48): cada lado tem, por rodada, metade dos membros em reações; quem reagiu descansa na rodada seguinte.
 *  Reações extras de habilidade (`bonus`) não gastam a cota nem o descanso. */
export type ReactionTeam = { sideOf: (id: string) => string | undefined; teamSize: (side: string) => number; onEnded?: (name: string) => void }

/** 4.9: reagir divide o turno: quem reagiu se move quando quiser e age na ordem da fila (quem clicou primeiro).
 *  `skip` tira quem não pode (caído, na própria vez); `locked` (sem ação) não segura a fila.
 *  `baseOf`: reações por rodada (Elite 2, Boss 3, demais 1); 4.6: habilidades dão extras. */
export function useReactions(battleId: string | null, round: number, turnIndex: number, nameOf: (id: string) => string, skip: (id: string) => boolean, locked: (id: string) => boolean, baseOf: (id: string) => number, team: ReactionTeam) {
  const [rows, setRows] = useState<Record<string, ReactionRow>>({})
  const [bonus, setBonus] = useState<Record<string, ReactionBonus>>({})
  const [flash, setFlash] = useState<{ id: string; name: string } | null>(null)
  const nameRef = useRef(nameOf)
  nameRef.current = nameOf
  const roundRef = useRef(round)
  roundRef.current = round
  const seen = useRef(new Set<string>())
  const endedRef = useRef(team.onEnded)
  endedRef.current = team.onEnded
  const rowsRef = useRef(rows)
  rowsRef.current = rows

  const loaded = useRef(false)

  const store = useCallback((row: ReactionRow) => setRows((prev) => ({ ...prev, [reactionKey(row)]: row })), [])
  // Reação nova: se o uso já foi marcado aqui, o aviso atrasado do Realtime não desfaz.
  const add = useCallback((row: ReactionRow) => setRows((prev) => ({ ...prev, [reactionKey(row)]: { ...row, ...prev[reactionKey(row)] } })), [])

  useEffect(() => {
    if (!battleId) return
    let alive = true
    supabase.from('battle_reactions').select('*').eq('battle_session_id', battleId).gte('round_number', round - 1)
      .then(({ data }) => {
        if (!alive) return
        const list = (data as ReactionRow[] | null) ?? []
        // Ao abrir a mesa, não repete o aviso das reações que já estavam abertas.
        if (!loaded.current) { loaded.current = true; for (const r of list) seen.current.add(reactionKey(r)) }
        setRows(Object.fromEntries(list.map((r) => [reactionKey(r), r])))
      })
    supabase.from('battle_reaction_bonus').select('participant_id, extra, until_round').eq('battle_session_id', battleId)
      .then(({ data }) => { if (alive && data) setBonus(Object.fromEntries((data as ReactionBonus[]).map((b) => [b.participant_id, b]))) })
    return () => { alive = false }
  }, [battleId, round])

  useEffect(() => {
    if (!battleId) return
    const ch = supabase.channel('vtt-react:' + battleId)
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'battle_reactions', filter: 'battle_session_id=eq.' + battleId }, (p) => {
      if (p.eventType === 'INSERT') add(p.new as ReactionRow)
      else if (p.eventType === 'UPDATE') {
        const row = p.new as ReactionRow
        const before = rowsRef.current[reactionKey(row)]
        // Encerrada sem agir (o mestre tocou no × ou a pessoa desistiu): avisa a mesa.
        if (row.closed && !row.basic_used && !row.ability_used && before && !before.closed) endedRef.current?.(nameRef.current(row.participant_id))
        store(row)
      }
    }).subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [battleId, add, store])

  // Canal próprio: sem o patch 36 a tabela não existe, e isso não pode derrubar o aviso de reação.
  useEffect(() => {
    if (!battleId) return
    const ch = supabase.channel('vtt-react-bonus:' + battleId)
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'battle_reaction_bonus', filter: 'battle_session_id=eq.' + battleId }, (p) => {
      const row = p.new as Partial<ReactionBonus>
      if (row.participant_id) setBonus((prev) => ({ ...prev, [row.participant_id!]: row as ReactionBonus }))
    }).subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [battleId])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 3000)
    return () => clearTimeout(t)
  }, [flash])

  const react = useCallback(async (participantId: string): Promise<string | null> => {
    const { data, error } = await supabase.rpc('combat_react', { p_participant: participantId })
    if (error) return error.message
    const r = data as { round?: number; used?: number; turn?: number; seq?: number } | null
    const rb = data as { bonus?: boolean } | null
    add({ participant_id: participantId, round_number: r?.round ?? roundRef.current, slot: r?.used ?? 1, turn_index: r?.turn ?? null, basic_used: false, ability_used: false, seq: r?.seq, closed: false, bonus: !!rb?.bonus })
    return null
  }, [add])

  const extra = (id: string) => (bonus[id] && bonus[id].until_round >= round ? bonus[id].extra : 0)
  const total = (id: string) => baseOf(id) + extra(id)
  const mine = (id: string) => Object.values(rows).filter((r) => r.participant_id === id && r.round_number === round)
  // Mesma regra do servidor (combat_open_reaction).
  const teamTotal = (side: string | undefined) => Math.max(1, Math.ceil(team.teamSize(side ?? '') / 2))
  const teamUsed = (side: string | undefined) => Object.values(rows).filter((r) => r.round_number === round && !r.bonus && team.sideOf(r.participant_id) === side).length
  const rested = (id: string) => !Object.values(rows).some((r) => r.participant_id === id && r.round_number === round - 1 && !r.bonus)
  const normalLeft = (id: string) => {
    const side = team.sideOf(id)
    if (!rested(id)) return 0
    return Math.max(0, Math.min(baseOf(id) - mine(id).filter((r) => !r.bonus).length, teamTotal(side) - teamUsed(side)))
  }
  const extraLeft = (id: string) => Math.max(0, extra(id) - mine(id).filter((r) => r.bonus).length)
  const left = (id: string) => normalLeft(id) + extraLeft(id)
  /** Por que não pode reagir agora (null = pode). */
  const why = (id: string): string | null => {
    if (left(id) > 0) return null
    const side = team.sideOf(id)
    if (!rested(id)) return 'Reagiu na rodada passada: descansa nesta'
    if (mine(id).filter((r) => !r.bonus).length >= baseOf(id)) return 'Reação já usada nesta rodada'
    return `A equipe já usou as ${teamTotal(side)} reações desta rodada`
  }
  const teamLeft = (id: string) => { const side = team.sideOf(id); return Math.max(0, teamTotal(side) - teamUsed(side)) }
  // 5.0.1: cada reação vale uma ação (básico ou habilidade). Está aberta enquanto não for usada.
  const open = (id: string) => mine(id).some((r) => r.turn_index === turnIndex && !r.closed)
  // Marca na hora o que acabou de ser usado; o Realtime confirma depois.
  const spend = (id: string) => {
    const row = mine(id).filter((r) => r.turn_index === turnIndex && !r.closed).sort((a, b) => a.slot - b.slot)[0]
    if (row) store({ ...row, basic_used: true, ability_used: true, closed: true })
  }

  // Quem divide o turno agora (até concluir ou o turno passar), na ordem em que entrou.
  const openRows = Object.values(rows)
    .filter((r) => r.round_number === round && r.turn_index === turnIndex && !r.closed && !skip(r.participant_id))
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
  const sharing = [...new Set(openRows.map((r) => r.participant_id))]
  // Fila das ações: quem ainda tem o que fazer, por ordem de clique.
  const waiting = openRows.filter((r) => !locked(r.participant_id))
  const head = waiting[0] ?? null
  const headKey = head ? reactionKey(head) : null
  const headId = head?.participant_id ?? null
  // O aviso grande sai quando a pessoa assume a ponta da fila.
  useEffect(() => {
    if (!headKey || !headId || seen.current.has(headKey)) return
    seen.current.add(headKey)
    setFlash({ id: headKey, name: nameRef.current(headId) })
  }, [headKey, headId])

  const end = async (id: string): Promise<string | null> => {
    const { error } = await supabase.rpc('combat_reaction_end', { p_participant: id })
    if (error) return error.message
    const wasOpen = mine(id).some((r) => r.turn_index === turnIndex && !r.closed)
    setRows((prev) => Object.fromEntries(Object.entries(prev).map(([k, r]) => [k, r.participant_id === id && r.round_number === round && r.turn_index === turnIndex ? { ...r, closed: true } : r])))
    if (wasOpen) endedRef.current?.(nameRef.current(id))
    return null
  }

  return { total, left, why, teamLeft, teamTotal: (id: string) => teamTotal(team.sideOf(id)), open, spend, flash, react, end, sharing, queue: waiting.map((r) => r.participant_id), headId }
}

export function ReactionFlash({ name }: { name: string }) {
  return (
    <div className="vtt-react-flash pointer-events-none fixed inset-x-0 top-1/3 z-[80] text-center" role="status">
      <p className="font-body text-4xl text-amber-200 short:text-3xl"><BoltIcon size={32} className="mr-2 inline-block -translate-y-0.5 text-amber-300" />{name} está reagindo!</p>
    </div>
  )
}

// ---------- 3.5: emotes ----------
export const EMOTES = ['😂', '😮', '😡', '😢', '😎', '🔥', '💀', '👏', '❤️', '🤔', '😱', '🙏'] as const
const EMOTE_BURST = 3
const EMOTE_COOLDOWN_MS = 20000
const EMOTE_SHOW_MS = 3500
export type EmoteBubble = { id: string; participantId: string; emoji: string }

/** Emoji em cima do token, para a mesa toda. Anti-spam: 3 seguidos e 20 s de recarga. */
export function useEmotes(battleId: string | null) {
  const [bubbles, setBubbles] = useState<EmoteBubble[]>([])
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const used = useRef(0)
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

  const show = useCallback((b: EmoteBubble) => {
    setBubbles((prev) => [...prev.filter((o) => o.participantId !== b.participantId), b])
    setTimeout(() => setBubbles((prev) => prev.filter((o) => o.id !== b.id)), EMOTE_SHOW_MS)
  }, [])

  useEffect(() => {
    if (!battleId) return
    const ch = supabase.channel('vtt-emote:' + battleId)
    ch.on('broadcast', { event: 'emote' }, ({ payload }) => {
      const b = payload as EmoteBubble
      if (b?.id && b.participantId && EMOTES.includes(b.emoji as (typeof EMOTES)[number])) show(b)
    }).subscribe()
    chRef.current = ch
    return () => { chRef.current = null; void supabase.removeChannel(ch) }
  }, [battleId, show])

  // Relógio só enquanto há recarga (para o contador no botão).
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return
    const t = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= cooldownUntil) clearInterval(t)
    }, 500)
    return () => clearInterval(t)
  }, [cooldownUntil])

  const remaining = Math.max(0, Math.ceil((cooldownUntil - now) / 1000))
  const send = useCallback((participantId: string, emoji: string) => {
    if (Date.now() < cooldownUntil) return
    const b: EmoteBubble = { id: crypto.randomUUID(), participantId, emoji }
    show(b)
    void chRef.current?.send({ type: 'broadcast', event: 'emote', payload: b })
    used.current += 1
    if (used.current >= EMOTE_BURST) {
      used.current = 0
      const until = Date.now() + EMOTE_COOLDOWN_MS
      setCooldownUntil(until)
      setNow(Date.now())
    }
  }, [cooldownUntil, show])

  return { bubbles, send, remaining, left: EMOTE_BURST - used.current }
}

// ---------- 3.5: cinemática da Ultimate (Suprema) ----------
export type UltShow = { id: string; name: string; ability: string; imageUrl: string | null; colors: [string, string] }

// Faixas do glitch: [topo %, altura px, esquerda %, largura %, atraso s, clara]. Fixas, para não sortear a cada render.
const SLICES: [number, number, number, number, number, boolean][] = [
  [6, 3, 8, 34, 0.2, true], [17, 10, 46, 30, 0.34, false], [31, 2, 24, 52, 0.26, true], [48, 14, 4, 22, 0.42, false],
  [63, 3, 58, 36, 0.3, true], [76, 9, 18, 28, 0.38, false], [91, 2, 40, 44, 0.22, true],
]

/** Arte entra pelo canto e o nome da ultimate aparece sobre uma faixa na cor da ficha, com glitch curto na entrada e na saída. */
export function UltCinematic({ ult, onDone }: { ult: UltShow; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600)
    return () => clearTimeout(t)
  }, [ult.id, onDone])
  useEffect(() => tocarSomSuprema(), [ult.id])
  const [a, b] = ult.colors
  return (
    <div className="vtt-ult pointer-events-none fixed inset-0 z-[82] overflow-hidden" aria-live="polite">
      <div className="vtt-ult-dim absolute inset-0 bg-black/55" />
      <div className="vtt-ult-band absolute inset-x-0 top-1/2 h-48 -translate-y-1/2 short:h-32">
        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${a}26, ${a}99 45%, ${b}cc 80%, ${b}55), #08080acc` }} />
        <div className="vtt-ult-scan absolute inset-0" />
        <div className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${a} 20%, #fff 60%, transparent)` }} />
        <div className="absolute inset-x-0 bottom-0 h-px" style={{ background: `linear-gradient(90deg, transparent, #fff 35%, ${a} 80%, transparent)` }} />
        {SLICES.map(([top, height, left, width, delay, light]) => (
          <span key={top} className="vtt-ult-slice absolute" style={{ top: top + '%', height, left: left + '%', width: width + '%', animationDelay: delay + 's', background: light ? '#ffffffcc' : a }} />
        ))}
      </div>
      {ult.imageUrl && (
        <img src={ult.imageUrl} alt="" className="vtt-ult-art absolute bottom-0 right-[4%] h-[78%] max-w-[55%] object-contain object-bottom drop-shadow-[0_0_30px_rgba(0,0,0,0.8)]" />
      )}
      <div className="vtt-ult-text absolute left-[6%] top-1/2 max-w-[58%] -translate-y-1/2">
        <p className="font-body text-sm font-semibold uppercase tracking-[0.3em] text-neutral-200 short:text-xs">{ult.name}</p>
        <p className="relative mt-1 font-body text-5xl uppercase leading-none text-white short:text-3xl max-sm:text-3xl" style={{ textShadow: `0 2px 10px #000000b3, 0 0 26px ${a}` }}>
          {ult.ability}
          <span className="vtt-ult-ghost absolute inset-0" style={{ color: a }} aria-hidden>{ult.ability}</span>
          <span className="vtt-ult-ghost vtt-ult-ghost-2 absolute inset-0" aria-hidden>{ult.ability}</span>
        </p>
      </div>
    </div>
  )
}
