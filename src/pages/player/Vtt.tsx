import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Maximize, Minimize, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Image as KonvaImage, Layer, Stage, Text as KonvaText } from 'react-konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { ENEMY_TIER_CONFIG, calculateEpMax, calculateHpMax, damageSeverity, resolveTest } from '@/lib/diceEngine'
import { ELEMENTS } from '@/lib/gameData'
import { clamp01, type TokenRow } from '@/lib/vttTypes'
import VttSetup from '@/components/vtt/VttSetup'
import VttActionPanel, { type ParticleChip } from '@/components/vtt/VttActionPanel'
import { VttToken, useLoadedImage } from '@/components/vtt/VttToken'
import { useVttData, type ActionLogRow } from '@/components/vtt/useVttData'
import type { AbilityRow, ActionEffect, CharacterData, CooldownRow, EnemyInstanceData, Target } from '@/lib/combatTypes'

type TraitKey = 'attack' | 'resistance' | 'agility' | 'intellect' | 'charisma'
const TRAIT_LABEL: Record<TraitKey, string> = { attack: 'Ataque', resistance: 'Resistência', agility: 'Agilidade', intellect: 'Intelecto', charisma: 'Carisma' }
const TRAIT_KEYS = Object.keys(TRAIT_LABEL) as TraitKey[]

const ALLY_RING = { color: '#38bdf8', glow: '#0ea5e9' }
const ENEMY_RING: Record<string, { color: string; glow: string }> = {
  comum: { color: '#fca5a5', glow: '#f87171' },
  elite: { color: '#ef4444', glow: '#dc2626' },
  boss: { color: '#ff2d2d', glow: '#ff0000' },
}
const BASE_TOKEN_RADIUS = 0.022
const TIER_TOKEN_MULT: Record<string, number> = { comum: 1, elite: 1.25, boss: 1.5625 }
// Em telas de toque os tokens ficam 15% maiores (mais fáceis de tocar e de ver).
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const TOUCH_SCALE = IS_TOUCH ? 1.15 : 1
const DRAG_BROADCAST_MS = 33
const TOAST_MS = 4200
const DEFAULT_PARTICLE_COLORS: [string, string] = ['#8b5cf6', '#6d28d9']

// Partículas usam o slug sem acento ("glacis"); nome e gradiente vêm do gameData.
const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const ELEMENT_BY_SLUG = new Map(ELEMENTS.map((e) => [slugify(e.name), { name: e.name, colors: e.gradient ?? DEFAULT_PARTICLE_COLORS }]))

// Mesma ordem do servidor (combat_current_participant): iniciativa, nome em
// ordem de bytes (collate "C") e id. localeCompare divergiria em empates.
const byteCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function vidaMult(tier: string): number {
  return (ENEMY_TIER_CONFIG as Record<string, { vidaMult: number }>)[tier]?.vidaMult ?? 1
}
function charEpMax(c: CharacterData) {
  return calculateEpMax({ intellect: c.intellect, level: c.level })
}
function enemyEpMax(i: EnemyInstanceData) {
  return Math.round(calculateEpMax({ intellect: i.enemies.intellect, level: i.enemies.level }) * vidaMult(i.enemies.tier))
}
const pct = (cur: number, max: number) => String(max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0) + '%'
function tokenRadius(mapWidth: number, tier: string | null) {
  return Math.max(12, mapWidth * BASE_TOKEN_RADIUS * (tier ? TIER_TOKEN_MULT[tier] ?? 1 : 1)) * TOUCH_SCALE
}

// Celular em pé: a mesa pede para girar (o layout é pensado na horizontal).
// Só CSS decide quando aparece (.vtt-rotate em index.css), então reage na hora.
function RotateHint() {
  async function goLandscape() {
    try {
      await document.documentElement.requestFullscreen()
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      await orientation.lock?.('landscape')
    } catch { /* iOS não deixa travar: o aviso continua até girar */ }
  }
  return (
    <div className="vtt-rotate fixed inset-0 z-[90] flex-col items-center justify-center gap-4 bg-neutral-950/95 px-8 text-center backdrop-blur">
      <Smartphone size={44} strokeWidth={1.5} className="vtt-rotate-icon text-violet-300" />
      <p className="font-title text-lg font-bold">Gire o celular</p>
      <p className="font-body text-sm text-neutral-400">A mesa de combate foi feita para jogar na horizontal.</p>
      <button onClick={goLandscape} className="rounded-full bg-white px-5 py-2 font-body text-sm font-semibold text-neutral-950">Tela cheia na horizontal</button>
      <Link to="/player" className="font-body text-xs text-neutral-500">Voltar</Link>
    </div>
  )
}

type Toast = { id: string; targetId: string; amount: number; color: string }

function useElementSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const observerRef = useRef<ResizeObserver | null>(null)
  // Callback ref: mede assim que o elemento entra no DOM (funciona com render tardio).
  const ref = useCallback((node: T | null) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (!node) return
    const measure = () => {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    observerRef.current = observer
  }, [])
  useEffect(() => () => observerRef.current?.disconnect(), [])
  return { ref, size }
}

function HudPortrait({ url, name }: { url: string | null; name: string }) {
  return url
    ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    : <span className="flex h-full w-full items-center justify-center text-[12px] text-neutral-400">{name.slice(0, 2).toUpperCase()}</span>
}

export default function Vtt() {
  const { session, isMestre, loading: authLoading } = useAuth()
  const [toasts, setToasts] = useState<Toast[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [abilities, setAbilities] = useState<AbilityRow[]>([])
  const [cooldowns, setCooldowns] = useState<CooldownRow[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [isFull, setIsFull] = useState(false)
  const [actionSeq, setActionSeq] = useState(0)
  const [basicUsed, setBasicUsed] = useState<Set<string>>(() => new Set())
  const seenToasts = useRef(new Set<string>())
  const targetsRef = useRef(new Map<string, Target>())

  // Números flutuantes: soma dano (e cura) por alvo num número só por ação.
  // Cada resultado tem uma chave; quem agiu vê na hora e os demais pelo Realtime.
  const showResult = useCallback((key: string, entries: ActionEffect[]) => {
    if (seenToasts.current.has(key)) return
    seenToasts.current.add(key)
    if (seenToasts.current.size > 200) seenToasts.current = new Set([key])
    const damage = new Map<string, { amount: number; hpMax: number }>()
    const heal = new Map<string, number>()
    const walk = (list: ActionEffect[]) => {
      for (const e of list) {
        if (!e.target) continue
        if ((e.hp_loss ?? 0) > 0) {
          const cur = damage.get(e.target) ?? { amount: 0, hpMax: e.hp_max ?? targetsRef.current.get(e.target)?.hpMax ?? 1 }
          cur.amount += e.hp_loss ?? 0
          damage.set(e.target, cur)
        } else if ((e.healed ?? 0) > 0) {
          heal.set(e.target, (heal.get(e.target) ?? 0) + (e.healed ?? 0))
        }
        if (e.reaction?.secondary?.length) walk(e.reaction.secondary)
      }
    }
    walk(entries)
    const list: Toast[] = [
      ...[...damage].map(([targetId, d]) => ({ id: crypto.randomUUID(), targetId, amount: d.amount, color: damageSeverity({ amount: d.amount, hpMax: d.hpMax }).color })),
      ...[...heal].map(([targetId, amount]) => ({ id: crypto.randomUUID(), targetId, amount, color: '#22c55e' })),
    ]
    if (!list.length) return
    setToasts((prev) => [...prev, ...list])
    const ids = new Set(list.map((t) => t.id))
    setTimeout(() => setToasts((prev) => prev.filter((t) => !ids.has(t.id))), TOAST_MS)
  }, [])

  const onAction = useCallback((row: ActionLogRow) => {
    setActionSeq((n) => n + 1)
    if (row.kind === 'turn') showResult(`turn:${row.round_number}:${row.actor_participant_id}`, (row.result.ticks as ActionEffect[] | undefined) ?? [])
    else showResult(row.id, (row.result.effects as ActionEffect[] | undefined) ?? [])
  }, [showResult])

  const { battle, patchBattle, broadcastMove, map, tokens, setTokens, participants, charactersById, instancesById, effects, reload, refreshVitals, refreshEffects } = useVttData(!authLoading, onAction)

  const { ref: containerRef, size } = useElementSize<HTMLDivElement>()
  // Fallback garante que o Stage nunca nasce 0x0 (evita o erro de drawImage).
  const stageW = size.width > 0 ? size.width : 1280
  const stageH = size.height > 0 ? size.height : 720
  // O mapa (16:9) é desenhado "contido" no palco: sobra preto nas laterais em
  // tela cheia, sem cortar e sem distorcer. Tokens e números usam este retângulo.
  const mapRect = useMemo(() => {
    const ar = 16 / 9
    if (stageW / Math.max(1, stageH) > ar) {
      const w = stageH * ar
      return { x: (stageW - w) / 2, y: 0, w, h: stageH }
    }
    const h = stageW / ar
    return { x: 0, y: (stageH - h) / 2, w: stageW, h }
  }, [stageW, stageH])
  const mapImage = useLoadedImage(map?.image_url ?? null)

  // Jogador: sempre tela cheia (a página é o palco). Mestre: palco com cabeçalho,
  // a menos que entre em tela cheia pelo botão/F11.
  const masterView = isMestre
  const fullBleed = !masterView || isFull
  useEffect(() => {
    const onChange = () => setIsFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return }
    document.documentElement.requestFullscreen()
      .then(() => {
        if (!IS_TOUCH) return
        const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
        return orientation.lock?.('landscape')
      })
      .catch(() => {})
  }

  const participantsById = useMemo(() => new Map(participants.map((p) => [p.id, p] as const)), [participants])

  const targets = useMemo(() => {
    const out = new Map<string, Target>()
    for (const p of participants) {
      if (p.character_id) {
        const c = charactersById[p.character_id]
        if (!c) continue
        out.set(p.id, { participantId: p.id, label: p.name, side: p.side, kind: 'character', refId: c.id, portraitUrl: c.portrait_url, hpCurrent: c.hp_current, hpMax: calculateHpMax(c), resistance: c.resistance })
      } else if (p.enemy_instance_id) {
        const i = instancesById[p.enemy_instance_id]
        if (!i) continue
        out.set(p.id, { participantId: p.id, label: p.name, side: p.side, kind: 'enemy', refId: i.id, portraitUrl: i.enemies.portrait_url, hpCurrent: i.hp_current, hpMax: Math.round(calculateHpMax(i.enemies) * vidaMult(i.enemies.tier)), resistance: i.enemies.resistance })
      }
    }
    return out
  }, [participants, charactersById, instancesById])
  targetsRef.current = targets

  // Marcas e partículas por participante, calculadas uma vez por mudança de efeitos.
  const fxByParticipant = useMemo(() => {
    const out = new Map<string, { marks: number; particles: Map<string, number> }>()
    const get = (id: string) => {
      let v = out.get(id)
      if (!v) { v = { marks: 0, particles: new Map() }; out.set(id, v) }
      return v
    }
    for (const e of effects) {
      if (e.kind === 'marca') get(e.target_participant_id).marks += 1
      else if (e.kind === 'condicao' && e.condition_id?.startsWith('particula_')) {
        const fx = get(e.target_participant_id)
        const slug = e.condition_id.slice('particula_'.length)
        fx.particles.set(slug, (fx.particles.get(slug) ?? 0) + Math.max(1, e.stacks ?? 1))
      }
    }
    return out
  }, [effects])

  const sorted = useMemo(
    () => [...participants].sort((a, b) => b.initiative_total - a.initiative_total || byteCompare(a.name, b.name) || byteCompare(a.id, b.id)),
    [participants],
  )
  const turnIndex = battle && sorted.length ? battle.current_turn_index % sorted.length : 0
  const currentParticipant = sorted[turnIndex] ?? null
  const currentId = currentParticipant?.id ?? null

  const userId = session?.user.id ?? null
  const ownsParticipant = useCallback((participantId: string) => {
    const p = participantsById.get(participantId)
    const c = p?.character_id ? charactersById[p.character_id] : null
    return !!c && !!userId && c.user_id === userId
  }, [participantsById, charactersById, userId])

  const myParticipant = participants.find((p) => ownsParticipant(p.id)) ?? null
  const myChar = myParticipant?.character_id ? charactersById[myParticipant.character_id] : null
  const myTarget = myParticipant ? targets.get(myParticipant.id) ?? null : null
  const allies = participants.filter((p) => p.side === 'aliado')
  const enemies = participants.filter((p) => p.side === 'inimigo')
  const canAct = masterView || (!!currentId && currentId === myParticipant?.id)
  const selectedTarget = selectedId ? targets.get(selectedId) ?? null : null

  const actorChar = currentParticipant?.character_id ? charactersById[currentParticipant.character_id] : null
  const actorEnemy = currentParticipant?.enemy_instance_id ? instancesById[currentParticipant.enemy_instance_id] : null
  const actorEpCurrent = actorChar?.ep_current ?? actorEnemy?.ep_current ?? 0
  const actorEpMax = actorChar ? charEpMax(actorChar) : actorEnemy ? enemyEpMax(actorEnemy) : 0

  const basicKey = battle && currentId ? `${battle.id}:${battle.round_number}:${currentId}` : ''
  const basicAvailable = !!basicKey && !basicUsed.has(basicKey)

  const selectedParticles = useMemo<ParticleChip[]>(() => {
    const fx = selectedId ? fxByParticipant.get(selectedId) : undefined
    if (!fx) return []
    return [...fx.particles].map(([slug, count]) => {
      const info = ELEMENT_BY_SLUG.get(slug)
      return { element: slug, name: info?.name ?? slug, count, colors: info?.colors ?? DEFAULT_PARTICLE_COLORS }
    })
  }, [fxByParticipant, selectedId])

  // Habilidades de quem age: só mudam quando muda o participante da vez.
  const currentCharacterId = currentParticipant?.character_id ?? null
  const currentEnemyId = actorEnemy?.enemy_id ?? null
  useEffect(() => {
    if (!currentCharacterId && !currentEnemyId) { setAbilities([]); return }
    let active = true
    const select = 'ability_id, level, abilities(name, description, type, tipo_efeito, definition, combat_enabled)'
    const query = currentCharacterId
      ? supabase.from('character_abilities').select(select).eq('character_id', currentCharacterId)
      : supabase.from('enemy_abilities').select(select).eq('enemy_id', currentEnemyId as string)
    query.then(({ data }) => { if (active) setAbilities((data as unknown as AbilityRow[] | null) ?? []) })
    return () => { active = false }
  }, [currentCharacterId, currentEnemyId])

  // Recargas: mudam com o participante da vez e depois de cada ação.
  useEffect(() => {
    if (!currentId) { setCooldowns([]); return }
    let active = true
    supabase.from('battle_ability_cooldowns').select('ability_id, last_used_round').eq('participant_id', currentId)
      .then(({ data }) => { if (active) setCooldowns((data as CooldownRow[] | null) ?? []) })
    return () => { active = false }
  }, [currentId, actionSeq])

  // Callbacks estáveis para os tokens memoizados (lêem o estado atual por ref).
  const live = useRef({ canAct, mapRect, tokens })
  live.current = { canAct, mapRect, tokens }

  const onTokenSelect = useCallback((participantId: string) => {
    if (!live.current.canAct) { setNotice('Aguarde o seu turno.'); return }
    setNotice(null)
    setSelectedId(participantId)
  }, [])

  const toNormalized = useCallback((participantId: string, px: number, py: number) => {
    const { mapRect: rect, tokens: list } = live.current
    const token = list.find((t) => t.participant_id === participantId)
    if (!token) return null
    return { token, x: clamp01((px - rect.x) / Math.max(1, rect.w)), y: clamp01((py - rect.y) / Math.max(1, rect.h)) }
  }, [])

  // Enquanto arrasta, a posição vai por broadcast (~30x/s, sem passar pelo banco);
  // os outros veem o token deslizar em tempo real. O banco só grava ao soltar.
  const lastDragSent = useRef(0)
  const onTokenDrag = useCallback((participantId: string, px: number, py: number) => {
    const now = performance.now()
    if (now - lastDragSent.current < DRAG_BROADCAST_MS) return
    lastDragSent.current = now
    const n = toNormalized(participantId, px, py)
    if (n) broadcastMove(n.token.id, n.x, n.y, true)
  }, [toNormalized, broadcastMove])

  const onTokenMove = useCallback((participantId: string, px: number, py: number) => {
    const n = toNormalized(participantId, px, py)
    if (!n) return
    broadcastMove(n.token.id, n.x, n.y, false)
    setTokens((prev) => prev.map((t) => (t.id === n.token.id ? { ...t, x: n.x, y: n.y } : t)))
    void supabase.rpc('vtt_move_token', { p_token_id: n.token.id, p_x: n.x, p_y: n.y })
  }, [toNormalized, broadcastMove, setTokens])

  // Toque/clique no mapa vazio ou Esc fecha o painel de ação.
  const onStagePointer = useCallback((e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target === e.target.getStage()) setSelectedId(null)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedId(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // "Sua vez!": aviso grande + vibração quando o turno passa para o meu personagem.
  const myParticipantId = myParticipant?.id ?? null
  const [myTurnFlash, setMyTurnFlash] = useState(false)
  useEffect(() => {
    if (masterView || !myParticipantId || currentId !== myParticipantId) return
    setMyTurnFlash(true)
    navigator.vibrate?.([120, 60, 120])
    const t = setTimeout(() => setMyTurnFlash(false), 1800)
    return () => clearTimeout(t)
  }, [masterView, myParticipantId, currentId])

  // `ability === null` = ataque básico (0 PE, dano de habilidade Comum, 1x por turno).
  async function runAction(ability: AbilityRow | null, pontoVital: boolean, estourar: string | null) {
    if (!currentId || !selectedId || busy) return
    setBusy(true)
    setNotice(null)
    const actionId = crypto.randomUUID()
    try {
      const { data, error } = ability
        ? await supabase.rpc('combat_use_ability', {
            p_action_id: actionId,
            p_actor_participant_id: currentId,
            p_ability_id: ability.ability_id,
            p_target_participant_id: selectedId,
            p_ally_target_participant_id: null,
            p_ponto_vital: pontoVital,
            p_estourar: estourar,
          })
        : await supabase.rpc('combat_basic_attack', {
            p_action_id: actionId,
            p_actor_participant_id: currentId,
            p_target_participant_id: selectedId,
            p_estourar: estourar,
          })
      if (error) { setNotice('Ação não realizada: ' + error.message); return }
      if (!ability) setBasicUsed((prev) => new Set(prev).add(basicKey))
      showResult(actionId, (data as { effects?: ActionEffect[] } | null)?.effects ?? [])
      setSelectedId(null)
      setActionSeq((n) => n + 1)
      refreshVitals()
      refreshEffects()
    } finally { setBusy(false) }
  }

  async function nextTurn() {
    if (!battle || !currentId || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('combat_next_turn', { p_battle_id: battle.id, p_expected_index: battle.current_turn_index })
      if (error) { setNotice('Não foi possível passar o turno: ' + error.message); return }
      const res = data as { index?: number; skipped?: boolean; ticks?: ActionEffect[] } | null
      if (res && !res.skipped && typeof res.index === 'number') {
        // Aplica o turno novo na hora; o Realtime confirma depois.
        patchBattle({ current_turn_index: res.index, round_number: res.index === 0 ? battle.round_number + 1 : battle.round_number })
      }
      showResult(`turn:${battle.round_number}:${currentId}`, res?.ticks ?? [])
      setSelectedId(null)
      refreshVitals()
      refreshEffects()
    } finally { setBusy(false) }
  }

  function rollTrait(key: TraitKey) {
    const status = actorChar ? actorChar[key] : actorEnemy ? actorEnemy.enemies[key] : 0
    const r = resolveTest({ status, difficulty: 'regular' })
    const flag = r.critico ? ' (crítico)' : r.falhaCritica ? ' (falha crítica)' : ''
    setNotice(TRAIT_LABEL[key] + ': ' + r.total + flag + ' · dados ' + r.rolls.join(', '))
  }

  async function endBattle() {
    if (!battle || busy) return
    if (!window.confirm('Encerrar o combate ativo? O mapa e os efeitos serão removidos.')) return
    setBusy(true)
    setNotice(null)
    try {
      const instIds = participants.map((p) => p.enemy_instance_id).filter((v): v is string => !!v)
      const marker = '/battle-maps/'
      const idx = map?.image_url ? map.image_url.indexOf(marker) : -1
      await Promise.all([
        idx >= 0 && map?.image_url ? supabase.storage.from('battle-maps').remove([decodeURIComponent(map.image_url.slice(idx + marker.length))]) : null,
        supabase.from('battle_effects').delete().eq('battle_session_id', battle.id),
        supabase.from('battle_maps').delete().eq('battle_session_id', battle.id),
      ])
      const { error } = await supabase.from('battle_sessions').update({ status: 'ended' }).eq('id', battle.id)
      if (error) { setNotice('Não foi possível encerrar: ' + error.message); return }
      if (instIds.length) await supabase.from('enemy_instances').delete().in('id', instIds)
      setSelectedId(null)
      reload()
    } finally { setBusy(false) }
  }

  if (authLoading || battle === undefined) return null

  if (!battle) {
    if (isMestre) return <VttSetup mode="create" onDone={reload} />
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="font-title font-bold text-3xl">Mesa de combate</h1>
        <p className="mt-3 font-body text-neutral-400">Nenhum combate ativo no momento. O mestre prepara a mesa.</p>
        <Link to="/player" className="mt-6 inline-flex rounded-md bg-white px-6 py-3 font-body text-sm font-semibold text-neutral-950">Voltar</Link>
      </div>
    )
  }

  if (isMestre && !map) return <VttSetup mode="map" battleId={battle.id} onDone={reload} />

  const tokenAt = (participantId: string): TokenRow | undefined => tokens.find((t) => t.participant_id === participantId)
  const currentToken = currentId ? tokenAt(currentId) : undefined
  const currentInst = actorEnemy
  const currentR = tokenRadius(mapRect.w, currentInst ? currentInst.enemies.tier : null)

  return (
    <div className={fullBleed ? 'relative flex min-h-[100dvh] w-full flex-col justify-center p-1 short:p-0' : 'mx-auto flex min-h-[100dvh] max-w-7xl flex-col justify-center px-2 py-3 sm:px-4'}>
      {!masterView && <RotateHint />}
      {myTurnFlash && (
        <div className="vtt-myturn pointer-events-none fixed inset-x-0 top-1/3 z-[80] text-center font-title text-4xl font-bold text-violet-200 short:text-3xl" style={{ textShadow: '0 0 18px rgba(82,39,255,0.9)' }} role="status">
          Sua vez!
        </div>
      )}
      {masterView ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className={'font-title font-bold text-xl ' + (isFull ? 'hidden' : '')}>Mesa de combate</h1>
            <p className="font-body text-xs text-neutral-400">Rodada {battle.round_number} · Turno de {currentParticipant ? currentParticipant.name : '-'}</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={nextTurn} disabled={busy} className="rounded bg-white px-3 py-1.5 font-body text-xs font-semibold text-neutral-950 disabled:opacity-50">
              Próximo turno
            </button>
            <button onClick={endBattle} disabled={busy} className="rounded border border-red-500/60 px-3 py-1.5 font-body text-xs text-red-300 transition-colors hover:text-white disabled:opacity-50">Encerrar combate</button>
            <button onClick={toggleFullscreen} title="Tela cheia (F11)" className="flex items-center gap-1 rounded border border-neutral-700 px-2 py-1.5 font-body text-xs text-neutral-300 hover:text-white">
              {isFull ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
            <Link to="/player" className="font-body text-xs text-neutral-500 hover:text-white">Voltar</Link>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 short:top-1.5">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-neutral-700/70 bg-neutral-950/75 px-2 py-1 backdrop-blur">
            {canAct && (
              <button onClick={nextTurn} disabled={busy} className="rounded-full bg-white px-3 py-1 font-body text-xs font-semibold text-neutral-950 disabled:opacity-50">
                Encerrar meu turno
              </button>
            )}
            <button onClick={toggleFullscreen} title="Tela cheia (F11)" className="flex items-center gap-1 rounded-full px-2 py-1 font-body text-xs text-neutral-300 hover:text-white">
              {isFull ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
            <Link to="/player" className="rounded-full px-2 py-1 font-body text-xs text-neutral-400 hover:text-white">Voltar</Link>
          </div>
        </div>
      )}

      {masterView && (
        <div className={'mb-3 flex flex-wrap items-center gap-2 ' + (isFull ? 'hidden' : '')}>
          {sorted.map((p, i) => (
            <span key={p.id} className={'rounded-full border px-2 py-0.5 font-body text-[12px] ' + (i === turnIndex ? 'border-violet-400 text-violet-300' : 'border-neutral-700 text-neutral-400')}>
              {i + 1}. {p.name}
            </span>
          ))}
        </div>
      )}

      {notice && masterView && <p role="status" className="mb-2 font-body text-sm text-amber-200">{notice}</p>}

      <div ref={containerRef} className={'relative w-full overflow-hidden bg-neutral-950 ' + (fullBleed ? 'h-[calc(100dvh-0.5rem)] rounded-xl border border-neutral-800 short:h-[100dvh] short:rounded-none short:border-0' : 'aspect-[16/9] rounded-xl border border-neutral-800')}>
        <Stage width={stageW} height={stageH} onMouseDown={onStagePointer} onTouchStart={onStagePointer}>
          <Layer listening={false}>
            {mapImage
              ? <KonvaImage image={mapImage} x={mapRect.x} y={mapRect.y} width={mapRect.w} height={mapRect.h} />
              : <KonvaText text="Sem mapa: o mestre ainda não enviou uma imagem." x={16} y={16} fill="#737373" fontSize={14} />}
          </Layer>
          <Layer>
            {tokens.map((t) => {
              const target = targets.get(t.participant_id)
              const participant = participantsById.get(t.participant_id)
              const inst = participant?.enemy_instance_id ? instancesById[participant.enemy_instance_id] : null
              const ring = inst ? (ENEMY_RING[inst.enemies.tier] ?? ENEMY_RING.comum) : ALLY_RING
              const fx = fxByParticipant.get(t.participant_id)
              const particleSlugs = fx ? [...fx.particles.keys()] : []
              return (
                <VttToken
                  key={t.id}
                  participantId={t.participant_id}
                  x={mapRect.x + t.x * mapRect.w}
                  y={mapRect.y + t.y * mapRect.h}
                  r={tokenRadius(mapRect.w, inst ? inst.enemies.tier : null)}
                  imageUrl={target?.portraitUrl ?? null}
                  ringColor={ring.color}
                  glow={ring.glow}
                  hpPct={target && target.hpMax > 0 ? Math.max(0, Math.min(1, target.hpCurrent / target.hpMax)) : 0}
                  isCurrent={currentId === t.participant_id}
                  isSelected={selectedId === t.participant_id}
                  markCount={fx?.marks ?? 0}
                  particleCount={fx ? [...fx.particles.values()].reduce((a, b) => a + b, 0) : 0}
                  particleColor={ELEMENT_BY_SLUG.get(particleSlugs[0] ?? '')?.colors[0] ?? DEFAULT_PARTICLE_COLORS[0]}
                  draggable={masterView || ownsParticipant(t.participant_id)}
                  onSelect={onTokenSelect}
                  onDrag={onTokenDrag}
                  onMove={onTokenMove}
                />
              )
            })}
          </Layer>
        </Stage>

        {toasts.map((t) => {
          const tk = tokenAt(t.targetId)
          if (!tk) return null
          return (
            <div key={t.id} className="pointer-events-none absolute z-40 font-title text-3xl font-bold" style={{ left: mapRect.x + tk.x * mapRect.w, top: mapRect.y + tk.y * mapRect.h - 24, color: t.color, transform: 'translate(-50%, -50%)', textShadow: '0 0 10px #000' }}>
              {t.amount}
            </div>
          )
        })}

        {/* Indicador de turno: seta roxa acima do token de quem age (overlay HTML,
            sem redesenhar o Konva). Ancorada na borda de cima do anel, nunca entra no ícone. */}
        {currentToken && (
          <div className="vtt-turn-marker pointer-events-none absolute z-30" style={{ left: mapRect.x + currentToken.x * mapRect.w, top: mapRect.y + currentToken.y * mapRect.h - currentR - 6 }} aria-hidden>
            <ChevronDown size={34} strokeWidth={3.25} className="text-violet-400" style={{ filter: 'drop-shadow(0 0 7px rgba(82,39,255,0.95))' }} />
          </div>
        )}

        {notice && !masterView && (
          <p role="status" className="pointer-events-none absolute left-1/2 top-14 z-30 max-w-[80%] -translate-x-1/2 rounded-full bg-neutral-950/85 px-3 py-1 text-center font-body text-xs text-amber-200 backdrop-blur short:top-10">{notice}</p>
        )}

        {myTarget && myChar && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-3 rounded-xl border border-sky-500/40 bg-neutral-950/80 p-2 pr-4 backdrop-blur short:left-1.5 short:top-1.5 short:gap-2 short:p-1 short:pr-2.5">
            <div className="h-12 w-12 overflow-hidden rounded-full border border-sky-400/60 bg-neutral-900 short:h-9 short:w-9">
              <HudPortrait url={myTarget.portraitUrl} name={myTarget.label} />
            </div>
            <div className="min-w-[120px] short:min-w-[96px]">
              <p className="font-body text-xs text-neutral-200">{myTarget.label}</p>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800">
                  <div className="h-full bg-red-500" style={{ width: pct(myTarget.hpCurrent, myTarget.hpMax) }} />
                </div>
                <span className="font-body text-[10px] tabular-nums text-neutral-400">{myTarget.hpCurrent}/{myTarget.hpMax}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800">
                  <div className="h-full bg-sky-400" style={{ width: pct(myChar.ep_current, charEpMax(myChar)) }} />
                </div>
                <span className="font-body text-[10px] tabular-nums text-neutral-400">{myChar.ep_current}/{charEpMax(myChar)}</span>
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute right-3 top-3 z-20 flex max-h-[60%] max-w-[45%] flex-col flex-wrap-reverse content-start items-end gap-1 short:right-1.5 short:top-1.5 short:max-w-[30%] short:gap-0.5">
          {enemies.map((p) => {
            const t = targets.get(p.id)
            return (
              <div key={p.id} className={'flex items-center gap-2 rounded-lg border bg-neutral-950/75 px-2 py-1 backdrop-blur short:gap-1.5 short:px-1.5 short:py-0.5 ' + (currentId === p.id ? 'border-violet-400' : 'border-red-500/30')}>
                <div className="h-7 w-7 overflow-hidden rounded-full border border-red-400/50 bg-neutral-900 short:h-6 short:w-6">
                  <HudPortrait url={t?.portraitUrl ?? null} name={p.name} />
                </div>
                <div className="min-w-[70px] text-right short:min-w-[56px]">
                  <p className="font-body text-[12px] text-neutral-200">{p.name}</p>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-neutral-800">
                    <div className="h-full bg-red-500" style={{ width: t ? pct(t.hpCurrent, t.hpMax) : '0%' }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex max-w-[72%] flex-col gap-1.5 short:bottom-1.5 short:left-1.5 short:gap-1">
          {canAct && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-1">
              <span className="font-body text-[12px] text-neutral-500 short:hidden">Testar traço:</span>
              {TRAIT_KEYS.map((k) => (
                <button key={k} onClick={() => rollTrait(k)} className="rounded-full border border-neutral-700 bg-neutral-950/70 px-2 py-0.5 font-body text-[12px] text-neutral-300 backdrop-blur transition-colors hover:border-violet-400 hover:text-white">
                  {TRAIT_LABEL[k]}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {allies.map((p) => {
              const t = targets.get(p.id)
              const c = p.character_id ? charactersById[p.character_id] : null
              return (
                <div key={p.id} className={'flex items-center gap-2 rounded-lg border bg-neutral-950/75 px-2 py-1 backdrop-blur short:gap-1.5 short:px-1.5 short:py-0.5 ' + (currentId === p.id ? 'border-violet-400' : 'border-neutral-700')}>
                  <div className="h-8 w-8 overflow-hidden rounded-full border border-neutral-600 bg-neutral-900 short:h-6 short:w-6">
                    <HudPortrait url={t?.portraitUrl ?? null} name={p.name} />
                  </div>
                  <div className="min-w-[74px] short:min-w-[56px]">
                    <p className="font-body text-[12px] text-neutral-200">{p.name}</p>
                    <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-neutral-800">
                      <div className="h-full bg-emerald-400" style={{ width: t ? pct(t.hpCurrent, t.hpMax) : '0%' }} />
                    </div>
                    {c && (
                      <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-neutral-800">
                        <div className="h-full bg-sky-400" style={{ width: pct(c.ep_current, charEpMax(c)) }} />
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {canAct && selectedTarget && (
          <VttActionPanel
            target={selectedTarget}
            actorLabel={currentParticipant?.name ?? ''}
            abilities={abilities}
            epCurrent={actorEpCurrent}
            epMax={actorEpMax}
            cooldowns={cooldowns}
            currentRound={battle.round_number}
            busy={busy}
            particles={selectedParticles}
            basicAvailable={basicAvailable}
            onUse={runAction}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>

      {!canAct && (
        <p className="mt-3 font-body text-xs text-neutral-500 short:hidden">Aguardando o seu turno. Você pode arrastar o seu personagem.</p>
      )}
    </div>
  )
}
