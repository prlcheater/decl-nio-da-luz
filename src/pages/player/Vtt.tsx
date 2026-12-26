import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Dices, Lock, Maximize, Minimize, Smartphone, X, Zap } from 'lucide-react'
import { EMOTES, ReactionFlash, UltCinematic, VttPen, useEmotes, useReactions, type UltShow } from '@/components/vtt/VttExtras'
import { publishRoll } from '@/lib/diceFeed'
import { Link } from 'react-router-dom'
import Konva from 'konva'
import { Image as KonvaImage, Layer, Shape, Stage, Text as KonvaText } from 'react-konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import { loadSavedSummary, saveCombatMetrics } from '@/lib/combatMetrics'
import { summarizeCombat, type CombatSummary, type SummaryAction, type SummaryAlly } from '@/lib/combatSummary'
import { VttTurnQueue, type QueueEntry } from '@/components/vtt/VttTurnQueue'
import { ShieldBar } from '@/components/vtt/ShieldBar'
import { shieldGradient } from '@/lib/shield'
import VttSummary from '@/components/vtt/VttSummary'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { ENEMY_TIER_CONFIG, calculateEpMax, calculateHpMax, damageSeverity, resolveTest } from '@/lib/diceEngine'
import { AREAS } from '@/lib/abilityDefinition'
import { SUMMON_ICON } from '@/lib/abilityIcons'
import { sheetColors } from '@/lib/sheetColors'
import { summonTokenUrl } from '@/lib/summonToken'
import { FxRow, REACTION_NAME, effectDuration, effectLabel, elementInfo, type ParticipantFx } from '@/components/vtt/VttFx'
import { clamp01, type TokenRow } from '@/lib/vttTypes'
import VttSetup from '@/components/vtt/VttSetup'
import VttActionPanel, { type ParticleChip } from '@/components/vtt/VttActionPanel'
import { VttPiece, VttToken, useLoadedImage } from '@/components/vtt/VttToken'
import { SwapMenu, SwapPrompt, requestSwap, useTurnSwaps } from '@/components/vtt/VttTurnSwap'
import VttMusic from '@/components/vtt/VttMusic'
import { prepararSomSuprema } from '@/lib/somSuprema'
import { useVttData, type ActionLogRow } from '@/components/vtt/useVttData'
import type { AbilityRow, ActionEffect, CharacterData, CooldownRow, Target } from '@/lib/combatTypes'
import Voltar from '@/components/Voltar'

type TraitKey = 'attack' | 'resistance' | 'agility' | 'intellect' | 'charisma'
const TRAIT_LABEL: Record<TraitKey, string> = { attack: 'Ataque', resistance: 'Resistência', agility: 'Agilidade', intellect: 'Intelecto', charisma: 'Carisma' }
const TRAIT_KEYS = Object.keys(TRAIT_LABEL) as TraitKey[]

// 3.1: aviso do controle aplicado (em cima do token, como debuff).
const CONTROL_TOAST: Record<string, string> = { medo: 'Medo', imobilizacao: 'Imobilizado', silencio: 'Silenciado', atordoamento: 'Atordoado' }
// Estados que travam ação ou movimento (espelha as flags do catálogo no patch 39).
// 4.9: só petrificação, congelamento e atordoamento tiram a ação; os outros só prendem o token.
const BLOCKS_ACTION = new Set(['petrificacao', 'atordoamento', 'congelado'])
const BLOCKS_MOVE = new Set(['petrificacao', 'atordoamento', 'congelado', 'enraizado', 'imobilizacao'])
const BLOCKS_ABILITY = new Set(['silencio', 'medo'])
// 4.9: reações por rodada do inimigo forte (os demais têm 1).
const BASE_REACTIONS: Record<string, number> = { elite: 2, boss: 3 }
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
// Canvas em 3x (celulares top) pinta 9x mais pixels que em 1x: limitar a densidade
// deixa o arraste leve em aparelho simples sem perder nitidez visível.
if (typeof window !== 'undefined') Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2)
const DRAG_BROADCAST_MS = 33
const TOAST_MS = 4200

// Mesma ordem do servidor (combat_current_participant): iniciativa, nome em
// ordem de bytes (collate "C") e id. localeCompare divergiria em empates.
const byteCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function vidaMult(tier: string): number {
  return (ENEMY_TIER_CONFIG as Record<string, { vidaMult: number }>)[tier]?.vidaMult ?? 1
}
function charEpMax(c: CharacterData) {
  return calculateEpMax({ intellect: c.intellect, level: c.level })
}
const pct = (cur: number, max: number) => String(max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0) + '%'
type HudRect = { x: number; y: number; w: number; h: number }
/** Empurra um ponto (px) para fora das caixas do HUD, pelo lado livre mais perto, sem sair do mapa. */
function pushOutOfHud(x: number, y: number, r: number, rects: HudRect[], map: HudRect): { x: number; y: number } {
  const pad = r + 4
  for (let pass = 0; pass < 4; pass++) {
    const hit = rects.find((b) => x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad)
    if (!hit) break
    const options = [
      { x: hit.x - pad, y }, { x: hit.x + hit.w + pad, y },
      { x, y: hit.y - pad }, { x, y: hit.y + hit.h + pad },
    ].filter((o) => o.x >= map.x + r && o.x <= map.x + map.w - r && o.y >= map.y + r && o.y <= map.y + map.h - r)
    if (!options.length) break
    options.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    x = options[0].x; y = options[0].y
  }
  return { x, y }
}
function tokenRadius(mapWidth: number, tier: string | null) {
  return Math.max(12, mapWidth * BASE_TOKEN_RADIUS * (tier ? TIER_TOKEN_MULT[tier] ?? 1 : 1)) * TOUCH_SCALE
}

// Celular em pé: a mesa pede para girar (o layout é pensado na horizontal).
// Só CSS decide quando aparece (.vtt-rotate em index.css), então reage na hora.
/** Tela cheia + horizontal (Android deixa; iPhone ignora o travamento). */
async function enterLandscapeFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
    await orientation.lock?.('landscape')
  } catch { /* sem suporte (iPhone): fica o aviso */ }
}

// 3.0: no toque, a mesa tenta entrar em tela cheia na horizontal no primeiro
// toque (o navegador exige um gesto). Sem tela cheia, pisca um aviso no topo.
function useTouchFullscreen(isFull: boolean) {
  useEffect(() => {
    if (!IS_TOUCH || isFull) return
    const once = () => { void enterLandscapeFullscreen() }
    window.addEventListener('touchend', once, { once: true })
    return () => window.removeEventListener('touchend', once)
  }, [isFull])
}
function FullscreenNudge({ isFull }: { isFull: boolean }) {
  if (!IS_TOUCH || isFull) return null
  return (
    <button onClick={() => void enterLandscapeFullscreen()}
      className="vtt-nudge fixed left-1/2 top-2 z-[85] -translate-x-1/2 rounded-[3px] border border-violet-400/70 bg-neutral-950/95 px-3 py-1.5 text-center font-body text-[12px] text-violet-100">
      Para uma melhor experiência, gire o celular e toque aqui para a tela cheia
    </button>
  )
}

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
      <Voltar />
    </div>
  )
}

// Aviso flutuante sobre o token: número (dano/cura) ou texto (reação, buff, escudo, condição).
// `gradient` pinta o texto com o gradiente do elemento (reações).
type RoundLogRow = { actor_participant_id: string | null; kind: string; tier: string | null; vital: string | null; soltar: string | null }
type Toast = { id: string; targetId: string; text: string; color: string; gradient?: [string, string]; small?: boolean; below?: boolean }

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
  const { session, profile, isMestre, loading: authLoading } = useAuth()
  // 3.5: ficha rápida (vida, energia e efeitos) de quem foi tocado fora da própria vez.
  const [infoId, setInfoId] = useState<string | null>(null)
  const [reactOpen, setReactOpen] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [abilities, setAbilities] = useState<AbilityRow[]>([])
  const [cooldowns, setCooldowns] = useState<CooldownRow[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [isFull, setIsFull] = useState(false)
  useTouchFullscreen(isFull)
  const [actionSeq, setActionSeq] = useState(0)
  const [basicUsed, setBasicUsed] = useState<Set<string>>(() => new Set())
  const [traitsOpen, setTraitsOpen] = useState(false)
  // Habilidade em área à espera do círculo no mapa (centro normalizado 0–1).
  const [areaPick, setAreaPick] = useState<{ ability: AbilityRow; pontoVital: boolean; estourar: string | null; cx: number; cy: number } | null>(null)
  const areaPickRef = useRef(areaPick)
  areaPickRef.current = areaPick
  // Resultado do teste de traço (card no topo; some sozinho).
  const [traitRoll, setTraitRoll] = useState<{ id: number; who: string; trait: string; rolls: number[]; kept: number; modifier: number; total: number; crit: boolean; fumble: boolean } | null>(null)
  const [pingId, setPingId] = useState<string | null>(null)
  const pingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pingParticipant = useCallback((participantId: string) => {
    setPingId(participantId)
    if (pingTimer.current) clearTimeout(pingTimer.current)
    pingTimer.current = setTimeout(() => setPingId(null), 1300)
  }, [])
  useEffect(() => () => { if (pingTimer.current) clearTimeout(pingTimer.current) }, [])
  const seenToasts = useRef(new Set<string>())
  const targetsRef = useRef(new Map<string, Target>())
  const reactionNoticeRef = useRef<(text: string) => void>(setNotice)

  // Números flutuantes: soma dano (e cura) por alvo num número só por ação.
  // Cada resultado tem uma chave; quem agiu vê na hora e os demais pelo Realtime.
  // Quem vê buff/debuff/condição: mestre, quem aplicou e o dono do alvo (atualizado a cada render).
  const fxVisibleRef = useRef<(source: string | null, target: string) => boolean>(() => false)
  const showResult = useCallback((key: string, entries: ActionEffect[], actorId: string | null = null) => {
    if (seenToasts.current.has(key)) return
    seenToasts.current.add(key)
    if (seenToasts.current.size > 200) seenToasts.current = new Set([key])
    const damage = new Map<string, { amount: number; hpMax: number }>()
    const heal = new Map<string, number>()
    const labels: Toast[] = []
    // below: escudo, cura, buff e invocação aparecem embaixo do token (em cima fica a seta da vez).
    const label = (targetId: string, text: string, color: string, gradient?: [string, string], below = false) =>
      labels.push({ id: crypto.randomUUID(), targetId, text, color, gradient, small: true, below })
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
        // 5.11: escudo do inimigo: quebra em destaque, imune e o quanto o escudo perdeu.
        if (e.shield_tipo) {
          const sg = shieldGradient(e.shield_tipo, e.shield_elemento)
          const who = targetsRef.current.get(e.target)?.label ?? e.target_name ?? 'alvo'
          if (e.shield_broke) {
            labels.push({ id: crypto.randomUUID(), targetId: e.target, text: 'Quebra!', color: sg[0], gradient: sg })
            reactionNoticeRef.current('Escudo de ' + who + ' quebrado')
          } else if (e.shield_immune) label(e.target, 'Imune', sg[0], sg)
          else if ((e.shield_hit ?? 0) > 0) label(e.target, 'Escudo −' + e.shield_hit, sg[0], sg)
        }
        // Reação: nome no gradiente do primeiro elemento (a marca que já estava no alvo).
        if (e.reaction) {
          const colors = elementInfo(e.reaction.consumed).colors
          // 3.5: reação em destaque sobre o alvo e aviso no topo para a mesa.
          const rname = REACTION_NAME[e.reaction.name] ?? e.reaction.name
          labels.push({ id: crypto.randomUUID(), targetId: e.target, text: rname + '!', color: colors[0], gradient: colors })
          reactionNoticeRef.current(rname + ' em ' + (targetsRef.current.get(e.target)?.label ?? 'alvo') + (e.reaction.name.startsWith('luz_') ? ': a equipe se fortalece' : ''))
        }
        if (e.kind === 'soltar') {
          const mod = e.modifier ? (e.modifier > 0 ? ' +' : ' −') + Math.abs(e.modifier) : ''
          label(e.target, e.success ? 'Soltou-se!' : 'Continua preso', e.success ? '#86efac' : '#f472b6')
          reactionNoticeRef.current(`${e.target_name} tentou se soltar: d20 ${e.roll}${mod} = ${e.total} (precisa de 11) · ${e.success ? 'conseguiu' : 'falhou'}`)
        } else if (e.resisted) label(e.target, 'Resistiu', '#86efac')
        else if (e.kind === 'invocacao') {
          const s = e as ActionEffect & { quantity?: number; summon_name?: string; summon_tier?: string; replaced?: number }
          if (s.replaced) reactionNoticeRef.current(`Limite de invocações em campo: ${s.replaced === 1 ? 'a mais antiga saiu' : `as ${s.replaced} mais antigas saíram`}`)
          label(e.target, `Invocou ${s.quantity ?? 1}x ${s.summon_name ?? 'Invocação'}`, SUMMON_ICON[s.summon_tier ?? 'comum']?.color ?? '#cbd5e1', undefined, true)
        } else if (e.kind === 'escudo' && e.raw) label(e.target, `Escudo +${e.raw}`, '#e5e7eb', undefined, true)
        else if (e.kind === 'energia' && (e.restored ?? 0) > 0) label(e.target, `+${e.restored} PE`, '#60a5fa', undefined, true)
        else if (e.kind === 'reacoes') label(e.target, `+${e.amount ?? 0} ${e.amount === 1 ? 'reação' : 'reações'}`, '#fcd34d', undefined, true)
        else if (e.kind === 'purificacao') label(e.target, 'Purificado', '#f5f5f5', undefined, true)
        else if (e.kind === 'controle') label(e.target, CONTROL_TOAST[e.state ?? ''] ?? 'Controle', '#f472b6')
        else if ((e.kind === 'buff' || e.kind === 'debuff' || e.kind === 'condicao') && fxVisibleRef.current(actorId, e.target)) {
          const l = effectLabel({ kind: e.kind, attribute: e.attribute ?? '', amount: e.amount ?? 0, label: null, condition_id: e.condition ?? null })
          label(e.target, l.text, l.color, undefined, e.kind === 'buff')
        }
        if (e.reaction?.secondary?.length) walk(e.reaction.secondary)
      }
    }
    walk(entries)
    const list: Toast[] = [
      ...labels,
      ...[...damage].map(([targetId, d]) => ({ id: crypto.randomUUID(), targetId, text: String(d.amount), color: damageSeverity({ amount: d.amount, hpMax: d.hpMax }).color })),
      ...[...heal].map(([targetId, amount]) => ({ id: crypto.randomUUID(), targetId, text: '+' + amount, color: '#22c55e', below: true })),
    ]
    if (!list.length) return
    setToasts((prev) => [...prev, ...list])
    const ids = new Set(list.map((t) => t.id))
    setTimeout(() => setToasts((prev) => prev.filter((t) => !ids.has(t.id))), TOAST_MS)
  }, [])

  // 3.5: Suprema (ultimate) dispara a cinemática para a mesa toda.
  const ultRef = useRef<(key: string, actorId: string, ability: string) => void>(() => {})
  const onAction = useCallback((row: ActionLogRow) => {
    setActionSeq((n) => n + 1)
    if (row.kind === 'ability' && row.result.tier === 'suprema' && !row.result.basico && !row.result.invocacao) ultRef.current(row.id, row.actor_participant_id, String(row.result.ability_name ?? 'Ultimate'))
    if (row.result.soltar) showResult(`soltar:${row.round_number}:${row.result.soltar}`, (row.result.effects as ActionEffect[] | undefined) ?? [])
    else if (row.kind === 'turn') showResult(`turn:${row.round_number}:${row.actor_participant_id}`, (row.result.ticks as ActionEffect[] | undefined) ?? [])
    else showResult(row.id, (row.result.effects as ActionEffect[] | undefined) ?? [], row.actor_participant_id)
  }, [showResult])

  const { battle, patchBattle, broadcastMove, map, tokens: rawTokens, setTokens, participants, charactersById, instancesById, summonerElement, effects, reload, refreshVitals, refreshEffects } = useVttData(!authLoading, onAction)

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

  // 3.0: ZONA SEGURA. As caixas fixas do HUD (fila, cards de inimigos, grupo e
  // ações) são medidas; nenhum token é desenhado nem solto embaixo delas.
  const [hudRects, setHudRects] = useState<HudRect[]>([])
  const stageRootRef = useRef<HTMLDivElement | null>(null)
  const setStageRoot = useCallback((el: HTMLDivElement | null) => { containerRef(el); stageRootRef.current = el }, [containerRef])
  useLayoutEffect(() => {
    const root = stageRootRef.current
    if (!root) return
    const measure = () => {
      const base = root.getBoundingClientRect()
      const next: HudRect[] = []
      root.querySelectorAll<HTMLElement>('[data-hud] > *').forEach((el) => {
        if (el.querySelector('.vtt-action-card') || el.classList.contains('vtt-action-card')) return
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) return
        next.push({ x: Math.round(r.left - base.left), y: Math.round(r.top - base.top), w: Math.round(r.width), h: Math.round(r.height) })
      })
      setHudRects((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    root.querySelectorAll<HTMLElement>('[data-hud] > *').forEach((el) => ro.observe(el))
    ro.observe(root)
    return () => ro.disconnect()
  }, [stageW, stageH, rawTokens.length, participants.length, battle?.id, battle?.status])
  const safeR = tokenRadius(mapRect.w, null) * 1.25
  const safeNorm = useCallback((x: number, y: number) => {
    const p = pushOutOfHud(mapRect.x + x * mapRect.w, mapRect.y + y * mapRect.h, safeR, hudRects, mapRect)
    return { x: clamp01((p.x - mapRect.x) / Math.max(1, mapRect.w)), y: clamp01((p.y - mapRect.y) / Math.max(1, mapRect.h)) }
  }, [mapRect, hudRects, safeR])
  const tokens = useMemo(() => rawTokens.map((t) => {
    const s = safeNorm(t.x, t.y)
    return s.x === t.x && s.y === t.y ? t : { ...t, ...s }
  }), [rawTokens, safeNorm])

  // 5.0.1: o mestre que tem personagem na mesa alterna entre jogar com ele (tela igual à de
  // qualquer jogador) e mestrar. A escolha vale até fechar a aba.
  const [playAs, setPlayAs] = useState(() => sessionStorage.getItem('vtt-jogar-como') === 'personagem')
  const hasOwnCharacter = participants.some((p) => !p.summoner_participant_id && !!session && charactersById[p.character_id ?? '']?.user_id === session.user.id)
  const masterView = isMestre && !(playAs && hasOwnCharacter)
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
      if (p.summoner_participant_id) {
        out.set(p.id, { participantId: p.id, label: p.name, side: p.side, kind: 'summon', refId: p.id, portraitUrl: summonTokenUrl(p.summon_tier, elementInfo(summonerElement[p.summoner_participant_id]).colors), hpCurrent: p.summon_hp ?? 0, hpMax: p.summon_hp_max ?? 1, resistance: 0 })
      } else if (p.character_id) {
        const c = charactersById[p.character_id]
        if (!c) continue
        out.set(p.id, { participantId: p.id, label: p.name, side: p.side, kind: 'character', refId: c.id, portraitUrl: c.portrait_url, hpCurrent: c.hp_current, hpMax: calculateHpMax(c), resistance: c.resistance })
      } else if (p.enemy_instance_id) {
        const i = instancesById[p.enemy_instance_id]
        if (!i) continue
        out.set(p.id, { participantId: p.id, label: p.name, side: p.side, kind: 'enemy', refId: i.id, portraitUrl: i.enemies.portrait_url, hpCurrent: i.hp_current, hpMax: Math.round(calculateHpMax(i.enemies) * vidaMult(i.enemies.tier)), resistance: i.enemies.resistance,
          shield: i.enemies.shield_tipo && i.enemies.shield_tipo !== 'nenhum' && (i.enemies.shield_max ?? 0) > 0 ? { current: Math.max(0, i.shield_current ?? 0), max: i.enemies.shield_max ?? 0, tipo: i.enemies.shield_tipo, elemento: i.enemies.shield_elemento ?? null, fraqueza: i.enemies.shield_fraqueza ?? null } : undefined })
      }
    }
    return out
  }, [participants, charactersById, instancesById, summonerElement])
  targetsRef.current = targets

  // Marcas e partículas por participante, calculadas uma vez por mudança de efeitos.
  const fxByParticipant = useMemo(() => {
    const out = new Map<string, ParticipantFx>()
    const get = (id: string) => {
      let v = out.get(id)
      if (!v) { v = { marks: [], particles: new Map(), effects: [] }; out.set(id, v) }
      return v
    }
    for (const e of effects) {
      if (e.kind === 'marca') get(e.target_participant_id).marks.push(e.element ?? '')
      else if (e.kind === 'condicao' && e.condition_id?.startsWith('particula_')) {
        const fx = get(e.target_participant_id)
        const slug = e.condition_id.slice('particula_'.length)
        fx.particles.set(slug, (fx.particles.get(slug) ?? 0) + Math.max(1, e.stacks ?? 1))
      } else get(e.target_participant_id).effects.push(e)
    }
    return out
  }, [effects])

  const sorted = useMemo(
    () => participants.filter((p) => !p.summoner_participant_id).sort((a, b) => b.initiative_total - a.initiative_total || byteCompare(a.name, b.name) || byteCompare(a.id, b.id)),
    [participants],
  )
  const turnIndex = battle && sorted.length ? battle.current_turn_index % sorted.length : 0
  const currentParticipant = sorted[turnIndex] ?? null
  const currentId = currentParticipant?.id ?? null

  const userId = session?.user.id ?? null
  const ownsParticipant = useCallback((participantId: string) => {
    const raw = participantsById.get(participantId)
    // Invocação: pertence a quem controla o invocador.
    const p = raw?.summoner_participant_id ? participantsById.get(raw.summoner_participant_id) : raw
    const c = p?.character_id ? charactersById[p.character_id] : null
    return !!c && !!userId && c.user_id === userId
  }, [participantsById, charactersById, userId])

  // 3.1: presença na mesa. Quem fechou o VTT ou caiu da conexão some para os
  // outros (token e card); o lugar na fila fica salvo e ele volta ao reconectar.
  const [online, setOnline] = useState<Set<string> | null>(null)
  const battleId = battle?.id ?? null
  useEffect(() => {
    if (!battleId || !userId) return
    const ch = supabase.channel('vtt-presence:' + battleId, { config: { presence: { key: userId } } })
    ch.on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(ch.presenceState()))))
      .subscribe((st) => { if (st === 'SUBSCRIBED') void ch.track({ at: Date.now() }) })
    return () => { setOnline(null); void supabase.removeChannel(ch) }
  }, [battleId, userId])
  const isOffline = useCallback((participantId: string) => {
    if (!online) return false
    const raw = participantsById.get(participantId)
    const p = raw?.summoner_participant_id ? participantsById.get(raw.summoner_participant_id) : raw
    const c = p?.character_id ? charactersById[p.character_id] : null
    return !!c?.user_id && !online.has(c.user_id)
  }, [online, participantsById, charactersById])

  const myParticipant = participants.find((p) => !p.summoner_participant_id && ownsParticipant(p.id)) ?? null
  const canSeeEffect = useCallback((source: string | null, target: string) =>
    masterView || ownsParticipant(target) || (!!source && ownsParticipant(source)), [masterView, ownsParticipant])
  fxVisibleRef.current = canSeeEffect
  // Card: partículas e marcas para todos; o resto só para quem pode ver.
  const cardFx = useCallback((participantId: string): ParticipantFx | undefined => {
    const fx = fxByParticipant.get(participantId)
    if (!fx || masterView) return fx
    return { ...fx, effects: fx.effects.filter((e) => canSeeEffect(e.source_participant_id, participantId)) }
  }, [fxByParticipant, masterView, canSeeEffect])
  const allies = participants.filter((p) => p.side === 'aliado' && !p.summoner_participant_id)
  const enemies = participants.filter((p) => p.side === 'inimigo' && !p.summoner_participant_id)
  // 3.5: as invocações agem num turno provisório logo depois do dono (o mestre abre
  // passando o turno; o servidor guarda o dono em summon_phase).
  const summonPhase = battle?.summon_phase ?? null
  const currentSummons = participants.filter((p) => !!summonPhase && p.summoner_participant_id === summonPhase && (p.summon_hp ?? 0) > 0)
  const myTurn = !!currentId && currentId === myParticipant?.id
  const selectedTarget = selectedId ? targets.get(selectedId) ?? null : null

  // Fila de turnos: mesma ordem do servidor, com retrato e quem já caiu.
  const queue = useMemo<QueueEntry[]>(() => sorted.map((p) => {
    const t = targets.get(p.id)
    return { id: p.id, name: p.name, portraitUrl: t?.portraitUrl ?? null, side: p.side, down: !!t && t.hpCurrent <= 0, mine: p.id === myParticipant?.id }
  }), [sorted, targets, myParticipant?.id])

  // 3.1: troca de turno (pedido na vez de quem pede; o aliado responde num pop-up).
  const nameOfP = useCallback((id: string) => participantsById.get(id)?.name ?? 'Aliado', [participantsById])
  const { swaps } = useTurnSwaps(battle?.id ?? null, battle?.round_number ?? 0, (s) => {
    if (s.status === 'accepted') { reload(); setNotice(nameOfP(s.from_participant_id) + ' e ' + nameOfP(s.to_participant_id) + ' trocaram de turno.') }
    else if (s.status === 'declined' && ownsParticipant(s.from_participant_id)) setNotice(nameOfP(s.to_participant_id) + ' recusou a troca.')
  })
  // 3.5: reação (1 por rodada, mais as extras de habilidade; o aviso aparece para todos).
  const alive = (id: string) => (targets.get(id)?.hpCurrent ?? 0) > 0
  // 3.5: desmaiado/imóvel (congelado, petrificado, imobilizado...) não reage nem rola dados.
  const isLocked = (id: string | null) => !!id && effects.some((e) => e.kind === 'condicao' && e.target_participant_id === id && BLOCKS_ACTION.has(e.condition_id ?? ''))
  const reactions = useReactions(battle?.id ?? null, battle?.round_number ?? 0, battle?.current_turn_index ?? 0,
    (id) => participantsById.get(id)?.name ?? 'Alguém', (id) => id === currentId || !alive(id), isLocked,
    (id) => BASE_REACTIONS[instancesById[participantsById.get(id)?.enemy_instance_id ?? '']?.enemies.tier ?? ''] ?? 1,
    { sideOf: (id) => participantsById.get(id)?.side, teamSize: (side) => participants.filter((p) => p.side === side && !p.summoner_participant_id).length,
      onEnded: (name) => reactionNoticeRef.current('Reação de ' + name + ' encerrada') })
  const myLocked = isLocked(myParticipant?.id ?? null)
  // 5.11: reagir custa 5% da energia máxima (o servidor confere de novo).
  const reactEnergy = (id: string) => {
    const p = participantsById.get(id)
    const c = charactersById[p?.character_id ?? '']
    if (c) return { ep: c.ep_current, cost: Math.ceil(charEpMax(c) * 0.05) }
    const i = instancesById[p?.enemy_instance_id ?? '']
    if (i) return { ep: i.ep_current, cost: Math.ceil(Math.round(calculateEpMax(i.enemies) * vidaMult(i.enemies.tier)) * 0.05) }
    return { ep: 0, cost: 0 }
  }
  const hasReactEnergy = (id: string) => { const e = reactEnergy(id); return e.ep >= e.cost }
  const canStartReaction = (id: string) => reactions.left(id) > 0 && !reactions.open(id) && !isLocked(id) && hasReactEnergy(id)
  const canReactMine = !!myParticipant && !masterView && alive(myParticipant.id) && !myTurn && canStartReaction(myParticipant.id)
  // 5.0.1: reagir vale uma ação (básico ou habilidade, sem Suprema) e termina sozinho, na ordem da fila:
  // quem clicou primeiro age primeiro. O mestre age pelos inimigos e personagens sem jogador; com o dele, joga em "Jogar como".
  const playerOwned = (p: { character_id: string | null } | null | undefined) => !!p && !!charactersById[p.character_id ?? '']?.user_id
  // 4.7.1: na vez de um jogador o mestre só assiste; para agir por ele, assume o turno (vale só para esta vez).
  // Inimigos e personagens sem jogador continuam com o mestre direto.
  const turnKey = (battle?.round_number ?? 0) + ':' + (currentId ?? '')
  const [assumedTurn, setAssumedTurn] = useState<string | null>(null)
  const currentIsPlayers = masterView && playerOwned(currentParticipant)
  const assumed = currentIsPlayers && assumedTurn === turnKey
  const ownsTurn = masterView ? !!currentId && (!currentIsPlayers || assumed) : myTurn
  // Inimigo na vez e outro na ponta da fila: o mestre alterna tocando no nome na faixa do topo.
  const [picked, setPicked] = useState<{ turn: string; id: string } | null>(null)
  const headId = reactions.headId
  const masterHead = masterView && headId && !playerOwned(participantsById.get(headId)) ? headId : null
  const pickedId = picked?.turn === turnKey ? picked.id : null
  const mySharing = !masterView && !!myParticipant && reactions.sharing.includes(myParticipant.id)
  const reactorId = masterView ? (pickedId === masterHead || !ownsTurn ? masterHead : null) : mySharing ? myParticipant.id : null
  const myQueuePos = mySharing ? reactions.queue.indexOf(myParticipant.id) : -1
  const pickActor = (id: string) => { setPicked({ turn: turnKey, id }); setSelectedId(null); setInfoId(null); setAreaPick(null) }
  // 5.11: quem reagiu aparece ao lado de quem está na vez, na ordem do clique. O mestre toca para alternar quem age.
  const queueReactors = reactions.sharing.map((id) => ({ id, name: nameOfP(id), portraitUrl: targets.get(id)?.portraitUrl ?? null, head: id === headId, acting: id === reactorId }))
  const pickInQueue = (id: string) => {
    if (masterView && (id === masterHead || (id === currentId && ownsTurn && !!masterHead))) pickActor(id)
    else pingParticipant(id)
  }
  const actingParticipant = reactorId ? participantsById.get(reactorId) ?? null : currentParticipant
  const actingId = actingParticipant?.id ?? null
  const canAct = reactorId ? reactorId === headId : ownsTurn
  const switchMode = () => {
    sessionStorage.setItem('vtt-jogar-como', masterView ? 'personagem' : 'mestre')
    setPlayAs(masterView)
    setAssumedTurn(null); setPicked(null); setSelectedId(null); setInfoId(null); setAreaPick(null)
    setReactOpen(false); setTraitsOpen(false); setEmoteOpen(false)
  }
  const toggleAssume = () => { setAssumedTurn(assumed ? null : turnKey); setPicked(null); setSelectedId(null); setInfoId(null) }
  // Inimigos e aliados sem jogador (ou do próprio mestre).
  const reactableEnemies = masterView ? [...enemies, ...allies.filter((p) => !playerOwned(p))].filter((p) => p.id !== currentId && alive(p.id) && canStartReaction(p.id)) : []
  async function doReact(participantId: string) {
    setReactOpen(false)
    const err = await reactions.react(participantId)
    if (err) { setNotice(err); return }
    setInfoId(null)
    if (masterView) setPicked({ turn: turnKey, id: participantId })
    else setSelectedId(null)
  }
  async function endReaction(participantId: string) {
    const err = await reactions.end(participantId)
    if (err) { setNotice(err); return }
    if (participantId === reactorId) setSelectedId(null)
  }
  // Mestre: ao reagir com alguém (ou tocar no nome dele na faixa), abre o leque dele mirando quem está na vez (ou o primeiro adversário de pé).
  useEffect(() => {
    if (!masterView || !reactorId) return
    const side = participantsById.get(reactorId)?.side
    const foes = participants.filter((p) => p.side !== side && alive(p.id))
    setInfoId(null)
    setAreaPick(null)
    setSelectedId((foes.find((p) => p.id === currentId) ?? foes[0])?.id ?? null)
  }, [masterView, reactorId]) // eslint-disable-line react-hooks/exhaustive-deps
  // 3.5: emotes (emoji em cima do token) e cinemática da ultimate.
  const emotes = useEmotes(battle?.id ?? null)
  const [emoteOpen, setEmoteOpen] = useState(false)
  const emotePid = masterView ? (canAct ? actingId : null) : myParticipant?.id ?? null
  const [ult, setUlt] = useState<UltShow | null>(null)
  const ultSeen = useRef(new Set<string>())
  ultRef.current = (key, actorId, abilityName) => {
    if (ultSeen.current.has(key)) return
    ultSeen.current.add(key)
    const p = participantsById.get(actorId)
    if (!p) return
    const fallback = targets.get(actorId)?.portraitUrl ?? null
    const base: [string, string] = p.side === 'inimigo' ? ['#ef4444', '#7f1d1d'] : ['#a78bfa', '#5b21b6']
    const open = (imageUrl: string | null, element?: string) => setUlt({ id: key, name: p.name, ability: abilityName, imageUrl, colors: sheetColors(p.character_id ? p.name : null, element, base) })
    // Skill Cut-in escolhido na ficha (personagem, NPC ou inimigo); sem ele, o retrato.
    const enemyId = p.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemy_id ?? null : null
    const query = p.character_id
      ? supabase.from('characters').select('ult_image_url, elements(name)').eq('id', p.character_id).maybeSingle()
      : enemyId ? supabase.from('enemies').select('ult_image_url, elements(name)').eq('id', enemyId).maybeSingle() : null
    if (!query) { open(fallback); return }
    void query.then(({ data }) => {
      const row = data as unknown as { ult_image_url: string | null; elements: { name: string } | null } | null
      open(row?.ult_image_url || fallback, row?.elements?.name)
    })
  }
  const closeUlt = useCallback(() => setUlt(null), [])
  useEffect(() => prepararSomSuprema(), [])
  const pendingSwaps = swaps.filter((s) => s.status === 'pending')
  const outgoingSwap = pendingSwaps.find((s) => s.from_participant_id === myParticipant?.id) ?? null
  // O mestre responde pelos personagens dele e pelos que não têm jogador.
  const answersFor = (id: string) => ownsParticipant(id) || (isMestre && !charactersById[participantsById.get(id)?.character_id ?? '']?.user_id)
  const incomingSwap = pendingSwaps.find((s) => answersFor(s.to_participant_id)) ?? null
  const swapped = (id: string) => swaps.some((s) => s.status === 'accepted' && (s.from_participant_id === id || s.to_participant_id === id))
  // Quem ainda vai jogar nesta rodada (o da vez conta até abrir o turno das invocações).
  const notPlayed = sorted.slice(summonPhase ? turnIndex + 1 : turnIndex)
  const swapAllies = myParticipant && alive(myParticipant.id) && !swapped(myParticipant.id) && notPlayed.some((p) => p.id === myParticipant.id)
    ? notPlayed
        .filter((p) => p.id !== myParticipant.id && p.side === myParticipant.side && !!p.character_id && (targets.get(p.id)?.hpCurrent ?? 0) > 0 && !swapped(p.id))
        .map((p) => ({ id: p.id, name: p.name }))
    : []

  // Resumo do fim do combate: guarda o elenco enquanto o combate existe; quando a
  // sessão some (o mestre encerrou), soma o log de ações e abre o pop-up para todos.
  const [summary, setSummary] = useState<CombatSummary | 'loading' | null>(null)
  const roster = useRef<{ battleId: string; allies: SummaryAlly[] } | null>(null)
  const summarized = useRef(new Set<string>())
  if (battle && participants.length) {
    roster.current = {
      battleId: battle.id,
      allies: allies.map((p) => {
        const t = targets.get(p.id)
        return { participantId: p.id, name: p.name, portraitUrl: t?.portraitUrl ?? null, hpCurrent: t?.hpCurrent ?? 0 }
      }),
    }
  }
  const openSummary = useCallback(async (battleId: string, alliesAtEnd: SummaryAlly[]) => {
    if (summarized.current.has(battleId)) return
    summarized.current.add(battleId)
    setSummary('loading')
    // 5.0.2: vale o resultado que o mestre gravou, igual para todos. A conta local é só reserva, se não salvou.
    const saved = await loadSavedSummary(battleId, alliesAtEnd)
    if (saved) { setSummary(saved); return }
    const { data } = await supabase.from('battle_actions')
      .select('actor_participant_id, kind, round_number, result')
      .eq('battle_session_id', battleId)
      .order('created_at', { ascending: true })
    setSummary(summarizeCombat((data as SummaryAction[] | null) ?? [], alliesAtEnd))
  }, [])
  const lastBattleId = useRef<string | null>(null)
  useEffect(() => {
    if (battle === undefined) return
    const prev = lastBattleId.current
    lastBattleId.current = battle ? battle.id : null
    if (prev && !battle && roster.current?.battleId === prev) void openSummary(prev, roster.current.allies)
  }, [battle, openSummary])

  const actorChar = actingParticipant?.character_id ? charactersById[actingParticipant.character_id] : null
  const actorEnemy = actingParticipant?.enemy_instance_id ? instancesById[actingParticipant.enemy_instance_id] : null
  const currentEnemy = currentParticipant?.enemy_instance_id ? instancesById[currentParticipant.enemy_instance_id] : null
  // 3.1: inimigo não gasta energia (custo 0 no servidor); só o elementalista conta PE.
  const actorEpCurrent = actorChar?.ep_current ?? 0
  const actorEpMax = actorChar ? charEpMax(actorChar) : 0
  // 3.1: controle em quem está na vez (incapacitado / silenciado / preso).
  const controlsOf = (participantId: string | null) => effects.filter((e) => e.kind === 'condicao' && e.target_participant_id === participantId).map((e) => e.condition_id ?? '')
  const actorControls = controlsOf(actingId)
  const actorLock: 'acao' | 'habilidade' | null = actorControls.some((c) => BLOCKS_ACTION.has(c)) ? 'acao' : actorControls.some((c) => BLOCKS_ABILITY.has(c)) ? 'habilidade' : null
  const actorStuck = actorControls.some((c) => BLOCKS_MOVE.has(c))
  const overloaded = actorControls.includes('sobrecarga')

  // 4.9: o que já foi gasto nesta rodada (ponto vital, Suprema e tentativa de se soltar).
  const [roundLog, setRoundLog] = useState<RoundLogRow[]>([])
  const roundNumber = battle?.round_number ?? 0
  useEffect(() => {
    if (!battleId) { setRoundLog([]); return }
    let active = true
    supabase.from('battle_actions').select('actor_participant_id, kind, tier:result->>tier, vital:result->>ponto_vital, soltar:result->>soltar')
      .eq('battle_session_id', battleId).eq('round_number', roundNumber)
      .then(({ data }) => { if (active) setRoundLog((data as unknown as RoundLogRow[] | null) ?? []) })
    return () => { active = false }
  }, [battleId, roundNumber, actionSeq])
  const actorLog = roundLog.filter((r) => r.kind === 'ability' && r.actor_participant_id === actingId)
  const vitalUsed = actorLog.some((r) => r.vital === 'true')
  const supremaUsed = !!actorChar && actorLog.some((r) => r.tier === 'suprema')

  // 4.9: tentar se soltar (d20 puro, 1 por rodada). Fora da vez, só quem está sem ação, gastando uma reação.
  const canBreakFree = (id: string) => {
    const p = participantsById.get(id)
    if (!p || !alive(id)) return false
    const owner = p.summoner_participant_id ?? id
    if (masterView ? playerOwned(participantsById.get(owner)) : !ownsParticipant(id)) return false
    if (!controlsOf(id).some((c) => BLOCKS_MOVE.has(c)) || roundLog.some((r) => r.soltar === id)) return false
    return currentId === owner || reactions.sharing.includes(id) || (owner === id && isLocked(id) && reactions.left(id) > 0)
  }
  const breakTitle = (id: string) => {
    const p = participantsById.get(id)
    const tier = p?.summoner_participant_id ? null : instancesById[p?.enemy_instance_id ?? '']?.enemies.tier
    const m = p?.character_id ? 0 : tier === 'boss' ? 6 : tier === 'elite' ? 2 : tier && p?.side === 'aliado' ? 0 : -4
    return `d20 puro${m ? (m > 0 ? ' +' : ' −') + Math.abs(m) : ''}, precisa de 11 (${50 + m * 5}%). Uma tentativa por rodada.`
  }
  async function breakFree(id: string) {
    if (!battle || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('combat_break_free', { p_participant: id })
      if (error) { setNotice(error.message); return }
      showResult(`soltar:${battle.round_number}:${id}`, [data as ActionEffect])
      setActionSeq((n) => n + 1)
      refreshEffects()
    } finally { setBusy(false) }
  }
  const stuckId = [masterView ? null : myParticipant?.id, actingId].find((id): id is string => !!id && canBreakFree(id)) ?? null

  const summonsReady = currentSummons.map((p) => ({ id: p.id, name: p.name, tier: p.summon_tier ?? 'comum', available: !basicUsed.has(`${battle?.id}:${battle?.round_number}:${p.id}`) }))

  const selectedParticles = useMemo<ParticleChip[]>(() => {
    const fx = selectedId ? fxByParticipant.get(selectedId) : undefined
    if (!fx) return []
    return [...fx.particles].map(([slug, count]) => {
      const info = elementInfo(slug)
      return { element: slug, name: info.name, count, colors: info.colors }
    })
  }, [fxByParticipant, selectedId])

  // Habilidades de quem age: só mudam quando muda o participante da vez.
  const currentCharacterId = actingParticipant?.character_id ?? null
  const currentEnemyId = actorEnemy?.enemy_id ?? null
  useEffect(() => {
    if (!currentCharacterId && !currentEnemyId) { setAbilities([]); return }
    let active = true
    setAbilities([]) // não mostra o leque de quem agia antes enquanto carrega
    const select = 'ability_id, level, abilities(name, description, type, tipo_efeito, definition, combat_enabled, icon)'
    const query = currentCharacterId
      ? supabase.from('character_abilities').select(select).eq('character_id', currentCharacterId)
      : supabase.from('enemy_abilities').select(select).eq('enemy_id', currentEnemyId as string)
    query.then(({ data }) => { if (active) setAbilities((data as unknown as AbilityRow[] | null) ?? []) })
    return () => { active = false }
  }, [currentCharacterId, currentEnemyId])

  // Recargas: mudam com o participante da vez e depois de cada ação.
  useEffect(() => {
    if (!actingId) { setCooldowns([]); return }
    let active = true
    supabase.from('battle_ability_cooldowns').select('ability_id, last_used_round').eq('participant_id', actingId)
      .then(({ data }) => { if (active) setCooldowns((data as CooldownRow[] | null) ?? []) })
    return () => { active = false }
  }, [actingId, actionSeq])

  // Callbacks estáveis para os tokens memoizados (lêem o estado atual por ref).
  // A seta de turno acompanha o token da vez também durante o arraste (DOM direto,
  // sem re-render): `markerR` é o raio desse token, para a seta ficar acima do anel.
  const markerR = tokenRadius(mapRect.w, currentEnemy ? currentEnemy.enemies.tier : null)
  const markerRef = useRef<HTMLDivElement>(null)
  const live = useRef({ canAct, mapRect, tokens, currentId, markerR, safeNorm })
  live.current = { canAct, mapRect, tokens, currentId, markerR, safeNorm }

  const onTokenSelect = useCallback((participantId: string) => {
    setNotice(null)
    // Fora da vez: abre a ficha rápida do token (vida, energia, efeitos).
    if (!live.current.canAct) { setInfoId((prev) => (prev === participantId ? null : participantId)); return }
    // Escolhendo área: tocar num token centraliza o círculo nele.
    if (areaPickRef.current) {
      const tk = live.current.tokens.find((t) => t.participant_id === participantId)
      if (tk) setAreaPick((prev) => (prev ? { ...prev, cx: tk.x, cy: tk.y } : prev))
      return
    }
    // 3.5: além do painel de ação, sobe o card grande do token (vida, energia, status).
    setInfoId(participantId)
    setSelectedId(participantId)
  }, [])

  const toNormalized = useCallback((participantId: string, px: number, py: number) => {
    const { mapRect: rect, tokens: list } = live.current
    const token = list.find((t) => t.participant_id === participantId)
    if (!token) return null
    return { token, x: clamp01((px - rect.x) / Math.max(1, rect.w)), y: clamp01((py - rect.y) / Math.max(1, rect.h)) }
  }, [])

  const placeMarker = useCallback((participantId: string, px: number, py: number, dragging: boolean) => {
    const el = markerRef.current
    if (!el || participantId !== live.current.currentId) return
    el.style.transition = dragging ? 'none' : ''
    el.style.left = px + 'px'
    el.style.top = py + 'px'
  }, [])

  // Enquanto arrasta, a posição vai por broadcast (~30x/s, sem passar pelo banco);
  // os outros veem o token deslizar em tempo real. O banco só grava ao soltar.
  const lastDragSent = useRef(0)
  const onTokenDrag = useCallback((participantId: string, px: number, py: number) => {
    placeMarker(participantId, px, py, true)
    const now = performance.now()
    if (now - lastDragSent.current < DRAG_BROADCAST_MS) return
    lastDragSent.current = now
    const n = toNormalized(participantId, px, py)
    if (n) broadcastMove(n.token.id, n.x, n.y, true)
  }, [toNormalized, broadcastMove, placeMarker])

  const onTokenMove = useCallback((participantId: string, px: number, py: number) => {
    const raw = toNormalized(participantId, px, py)
    if (!raw) return
    // Soltou embaixo do HUD: vai para a borda livre mais próxima.
    const n = { ...raw, ...live.current.safeNorm(raw.x, raw.y) }
    const before = { x: n.token.x, y: n.token.y }
    broadcastMove(n.token.id, n.x, n.y, false)
    setTokens((prev) => prev.map((t) => (t.id === n.token.id ? { ...t, x: n.x, y: n.y } : t)))
    void supabase.rpc('vtt_move_token', { p_token_id: n.token.id, p_x: n.x, p_y: n.y }).then(({ error }) => {
      if (!error) return
      // Recusado (fora da vez, por exemplo): volta para onde estava, para todos.
      setNotice(error.message)
      broadcastMove(n.token.id, before.x, before.y, false)
      setTokens((prev) => prev.map((t) => (t.id === n.token.id ? { ...t, ...before } : t)))
    })
  }, [toNormalized, broadcastMove, setTokens])

  // Toque/clique no mapa vazio ou Esc fecha o painel de ação.
  const onStagePointer = useCallback((e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target !== e.target.getStage()) return
    // Escolhendo área: tocar no mapa move o centro do círculo.
    if (areaPickRef.current) {
      const pos = e.target.getStage()?.getPointerPosition()
      const rect = live.current.mapRect
      if (pos) setAreaPick((prev) => (prev ? { ...prev, cx: clamp01((pos.x - rect.x) / Math.max(1, rect.w)), cy: clamp01((pos.y - rect.y) / Math.max(1, rect.h)) } : prev))
      return
    }
    setSelectedId(null)
    setInfoId(null)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAreaPick(null); setSelectedId(null); setInfoId(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 3.5: abriu o turno provisório das invocações (logo depois do dono): avisa a mesa.
  useEffect(() => {
    if (summonPhase) setNotice('Turno das invocações de ' + (participantsById.get(summonPhase)?.name ?? 'invocador'))
  }, [summonPhase]) // eslint-disable-line react-hooks/exhaustive-deps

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
  // Habilidade em área: primeiro abre o círculo no mapa (ou pega o lado todo, no "mapa todo").
  async function runAction(ability: AbilityRow | null, pontoVital: boolean, estourar: string | null, picked?: { primary: string; extras: string[] }) {
    if (!canAct || !actingId || !selectedId || busy) return
    const area = ability?.abilities.definition?.area ?? null
    if (ability && area && !picked) {
      const side = participantsById.get(selectedId)?.side
      if (area === 'mapa') {
        const all = participants.filter((p) => p.side === side && (targets.get(p.id)?.hpCurrent ?? 0) > 0).map((p) => p.id)
        return runAction(ability, pontoVital, estourar, { primary: selectedId, extras: all.filter((id) => id !== selectedId) })
      }
      const tk = tokenAt(selectedId)
      setAreaPick({ ability, pontoVital, estourar, cx: tk?.x ?? 0.5, cy: tk?.y ?? 0.5 })
      return
    }
    const targetId = picked?.primary ?? selectedId
    setAreaPick(null)
    setBusy(true)
    setNotice(null)
    const actionId = crypto.randomUUID()
    try {
      const { data, error } = ability
        ? await supabase.rpc('combat_use_ability', {
            p_action_id: actionId,
            p_actor_participant_id: actingId,
            p_ability_id: ability.ability_id,
            p_target_participant_id: targetId,
            p_ally_target_participant_id: null,
            p_ponto_vital: pontoVital,
            p_estourar: estourar,
            p_extra_targets: picked?.extras.length ? picked.extras : null,
          })
        : await supabase.rpc('combat_basic_attack', {
            p_action_id: actionId,
            p_actor_participant_id: actingId,
            p_target_participant_id: targetId,
            p_estourar: estourar,
          })
      if (error) { setNotice('Ação não realizada: ' + error.message); return }
      if (ability?.abilities.type === 'suprema') ultRef.current(actionId, actingId, ability.abilities.name)
      if (reactorId) reactions.spend(reactorId)
      showResult(actionId, (data as { effects?: ActionEffect[] } | null)?.effects ?? [], actingId)
      setSelectedId(null)
      setActionSeq((n) => n + 1)
      refreshVitals()
      refreshEffects()
    } finally { setBusy(false) }
  }

  // 2.8: ataque padrão de uma invocação no alvo escolhido.
  async function summonAttack(summonId: string) {
    if (!battle || !selectedId || busy) return
    setBusy(true)
    setNotice(null)
    const actionId = crypto.randomUUID()
    try {
      const { data, error } = await supabase.rpc('combat_summon_attack', { p_action_id: actionId, p_summon_id: summonId, p_target_participant_id: selectedId })
      if (error) { setNotice('Ação não realizada: ' + error.message); return }
      setBasicUsed((prev) => new Set(prev).add(`${battle.id}:${battle.round_number}:${summonId}`))
      showResult(actionId, (data as { effects?: ActionEffect[] } | null)?.effects ?? [], summonId)
      setSelectedId(null)
      refreshVitals()
      refreshEffects()
      reload()
    } finally { setBusy(false) }
  }

  async function nextTurn() {
    if (!battle || !currentId || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('combat_next_turn', { p_battle_id: battle.id, p_expected_index: battle.current_turn_index })
      if (error) { setNotice('Não foi possível passar o turno: ' + error.message); return }
      const res = data as { index?: number; round?: number; skipped?: boolean; ticks?: ActionEffect[]; summon_phase?: string | null } | null
      if (res && !res.skipped && res.summon_phase) {
        // 3.5: o dono tem invocações vivas: abre o turno provisório delas (a fila não anda).
        patchBattle({ summon_phase: res.summon_phase })
        setSelectedId(null)
        return
      }
      if (res && !res.skipped && typeof res.index === 'number') {
        // Aplica o turno novo na hora; o Realtime confirma depois (3.1: o servidor pula caídos e devolve a rodada).
        patchBattle({ current_turn_index: res.index, round_number: res.round ?? (res.index === 0 ? battle.round_number + 1 : battle.round_number), summon_phase: null })
      }
      showResult(`turn:${battle.round_number}:${currentId}`, res?.ticks ?? [])
      setSelectedId(null)
      refreshVitals()
      refreshEffects()
    } finally { setBusy(false) }
  }

  function rollTrait(key: TraitKey) {
    // 3.5: jogador testa com o próprio personagem a qualquer hora (reações);
    // o resultado vai para a mesa toda pelo feed de dados.
    const own = !masterView && myParticipant?.character_id ? charactersById[myParticipant.character_id] : null
    const char = own ?? actorChar
    const status = char ? char[key] : actorEnemy ? actorEnemy.enemies[key] : 0
    const r = resolveTest({ status, difficulty: 'regular' })
    setNotice(null)
    if (char && session) {
      void publishRoll({
        user_id: session.user.id, username: profile?.username ?? char.name, character_id: char.id, character_name: char.name,
        source: 'player', enemy_id: null, kind: 'teste', label: TRAIT_LABEL[key], difficulty: 'regular',
        rolls: r.rolls, kept: r.kept, modifier: r.modifier, total: r.total, critico: r.critico, falha_critica: r.falhaCritica,
      })
      return
    }
    setTraitRoll({ id: Date.now(), who: actingParticipant?.name ?? '', trait: TRAIT_LABEL[key], rolls: r.rolls, kept: r.kept, modifier: r.modifier, total: r.total, crit: r.critico, fumble: r.falhaCritica })
  }
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    if (!traitRoll) return
    const t = setTimeout(() => setTraitRoll(null), 6000)
    return () => clearTimeout(t)
  }, [traitRoll])

  async function endBattle() {
    if (!battle || busy) return
    if (!window.confirm('Encerrar o combate ativo? O mapa e os efeitos serão removidos.')) return
    setBusy(true)
    setNotice(null)
    try {
      // 4.8: guarda o combate nas Estatísticas antes de desmontar a mesa.
      const saveError = await saveCombatMetrics(battle.id, roster.current?.battleId === battle.id ? roster.current.allies : [], enemies.map((p) => {
        const t = targets.get(p.id)
        return { name: p.name, tier: instancesById[p.enemy_instance_id ?? '']?.enemies.tier ?? null, hp: Math.max(0, t?.hpCurrent ?? 0), hpMax: t?.hpMax ?? 0 }
      }))
      if (saveError && !window.confirm('Este combate não foi salvo nas Estatísticas (' + saveError + '). Encerrar mesmo assim?')) return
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
      // O mestre abre o resumo na hora (o elenco ainda está na tela); os jogadores
      // abrem quando a sessão some pelo Realtime.
      if (roster.current?.battleId === battle.id) void openSummary(battle.id, roster.current.allies)
      if (instIds.length) await supabase.from('enemy_instances').delete().in('id', instIds)
      setSelectedId(null)
      reload()
    } finally { setBusy(false) }
  }

  if (authLoading || battle === undefined) return null

  const summaryModal = summary ? <VttSummary summary={summary} onClose={() => setSummary(null)} /> : null

  if (!battle) {
    if (isMestre) return <>{summaryModal}<VttSetup mode="create" onDone={reload} /></>
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        {summaryModal}
        <h1 className="font-title font-bold text-3xl">Mesa de combate</h1>
        <p className="mt-3 font-body text-neutral-400">Nenhum combate ativo no momento. O mestre prepara a mesa.</p>
        <Voltar className="mt-6" />
      </div>
    )
  }

  if (isMestre && !map) return <VttSetup mode="map" battleId={battle.id} onDone={reload} />

  const tokenAt = (participantId: string): TokenRow | undefined => tokens.find((t) => t.participant_id === participantId)
  // Quem está dentro do círculo: vivos, do mesmo lado do alvo escolhido.
  const areaInfo = (() => {
    if (!areaPick || !selectedId) return null
    const radius = AREAS[areaPick.ability.abilities.definition?.area ?? 'media']?.radius ?? 0.12
    const side = participantsById.get(selectedId)?.side
    const inside = tokens.filter((t) => {
      const p = participantsById.get(t.participant_id)
      if (!p || p.side !== side || (targets.get(p.id)?.hpCurrent ?? 0) <= 0) return false
      return Math.hypot((t.x - areaPick.cx) * mapRect.w, (t.y - areaPick.cy) * mapRect.h) <= radius * mapRect.w
    }).map((t) => t.participant_id)
    return { radiusPx: radius * mapRect.w, inside }
  })()
  const ringOf = (participantId: string) => {
    const p = participantsById.get(participantId)
    if (p?.summoner_participant_id) return p.side === 'inimigo' ? ENEMY_RING.elite : ALLY_RING
    const inst = p?.enemy_instance_id ? instancesById[p.enemy_instance_id] : null
    return inst ? (ENEMY_RING[inst.enemies.tier] ?? ENEMY_RING.comum) : ALLY_RING
  }
  const currentToken = currentId ? tokenAt(currentId) : undefined
  const selectedToken = selectedId ? tokenAt(selectedId) : undefined
  // 3.1: a mira do alvo pega a cor do anel (azul aliado, vermelho do tier do inimigo).
  const selectedColor = selectedId ? ringOf(selectedId).color : '#ffffff'
  const selectedR = selectedId ? tokenRadius(mapRect.w, (() => { const p = participantsById.get(selectedId); return p?.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemies.tier ?? null : null })()) : 0
  const pingToken = pingId ? tokenAt(pingId) : undefined
  const pingR = pingId ? tokenRadius(mapRect.w, (() => { const p = participantsById.get(pingId); return p?.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemies.tier ?? null : null })()) : 0
  const showCluster = !(canAct && selectedTarget)
  // Dados: o jogador rola com o próprio personagem; o mestre, com quem ele controla agora.
  const diceLocked = masterView ? isLocked(actingId) : myLocked
  const panelOpen = canAct && !!selectedTarget && !areaPick
  const hud = 'bg-neutral-950/80' // sem backdrop-blur: sobre o canvas ele é refeito a cada quadro do arraste

  return (
    <div className="vtt-root relative h-[100dvh] w-full overflow-hidden">
      {!masterView && <RotateHint />}
      <FullscreenNudge isFull={isFull} />
      {summaryModal}
      {incomingSwap && <SwapPrompt swap={incomingSwap} fromName={nameOfP(incomingSwap.from_participant_id)} onError={setNotice} />}
      {reactions.flash && <ReactionFlash key={reactions.flash.id} name={reactions.flash.name} />}
      {ult && <UltCinematic key={ult.id} ult={ult} onDone={closeUlt} />}
      {myTurnFlash && (
        <div className="vtt-myturn pointer-events-none fixed inset-x-0 top-1/3 z-[80] text-center font-title text-4xl font-bold text-violet-200 short:text-3xl" role="status">
          Sua vez!
        </div>
      )}

      <div ref={setStageRoot} className="vtt-stage-bg relative h-full w-full overflow-hidden bg-neutral-950">
        <Stage width={stageW} height={stageH} onMouseDown={onStagePointer} onTouchStart={onStagePointer}>
          <Layer listening={false}>
            {mapImage
              ? <KonvaImage image={mapImage} x={mapRect.x} y={mapRect.y} width={mapRect.w} height={mapRect.h} />
              : <KonvaText text="Sem mapa: o mestre ainda não enviou uma imagem." x={stageW / 2 - 160} y={stageH / 2} width={320} align="center" fill="#525252" fontSize={13} />}
            {/* 3.0: grade por cima da imagem, cinza bem clarinho em gradiente. */}
            <Shape listening={false} perfectDrawEnabled={false} sceneFunc={(konvaCtx) => {
              const ctx = (konvaCtx as unknown as { _context: CanvasRenderingContext2D })._context
              const cols = map?.grid_cols ?? 16, rows = map?.grid_rows ?? 9
              const g = ctx.createLinearGradient(mapRect.x, mapRect.y, mapRect.x + mapRect.w, mapRect.y + mapRect.h)
              g.addColorStop(0, 'rgba(229,231,235,0.16)')
              g.addColorStop(0.5, 'rgba(163,163,163,0.08)')
              g.addColorStop(1, 'rgba(229,231,235,0.14)')
              ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath()
              for (let i = 1; i < cols; i++) { const x = Math.round(mapRect.x + (mapRect.w * i) / cols) + 0.5; ctx.moveTo(x, mapRect.y); ctx.lineTo(x, mapRect.y + mapRect.h) }
              for (let j = 1; j < rows; j++) { const y = Math.round(mapRect.y + (mapRect.h * j) / rows) + 0.5; ctx.moveTo(mapRect.x, y); ctx.lineTo(mapRect.x + mapRect.w, y) }
              ctx.stroke(); ctx.restore()
            }} />
          </Layer>
          <Layer>
            {tokens.filter((t) => masterView || !isOffline(t.participant_id)).map((t) => {
              const target = targets.get(t.participant_id)
              const participant = participantsById.get(t.participant_id)
              const inst = participant?.enemy_instance_id ? instancesById[participant.enemy_instance_id] : null
              const ring = ringOf(t.participant_id)
              const r = tokenRadius(mapRect.w, inst ? inst.enemies.tier : null)
              const common = {
                participantId: t.participant_id,
                x: mapRect.x + t.x * mapRect.w,
                y: mapRect.y + t.y * mapRect.h,
                imageUrl: target?.portraitUrl ?? null,
                // Mestre move qualquer um a qualquer hora; jogador, só o próprio, na sua vez ou reagindo.
                draggable: masterView || ((currentId === (participant?.summoner_participant_id ?? t.participant_id) || reactions.sharing.includes(t.participant_id)) && alive(t.participant_id) && ownsParticipant(t.participant_id) && !controlsOf(t.participant_id).some((c) => BLOCKS_MOVE.has(c))),
                onSelect: onTokenSelect,
                onDrag: onTokenDrag,
                onMove: onTokenMove,
              }
              return participant?.summoner_participant_id
                ? <VttPiece key={t.id} {...common} r={r * 0.8} glow={elementInfo(summonerElement[participant.summoner_participant_id]).colors[0]} sideColor={ring.color} />
                : <VttToken key={t.id} {...common} r={r} ringColor={ring.color} />
            })}
          </Layer>
        </Stage>

        {toasts.map((t) => {
          const tk = tokenAt(t.targetId)
          if (!tk) return null
          // Em cima (dano, reação, debuff): empilham para cima. Embaixo (cura, escudo, buff):
          // começam 5 px abaixo da borda do token e empilham para baixo.
          const stack = toasts.filter((o) => o.targetId === t.targetId && !!o.below === !!t.below)
          const cy = mapRect.y + tk.y * mapRect.h
          const p = participantsById.get(t.targetId)
          const r = tokenRadius(mapRect.w, p?.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemies.tier ?? null : null)
          // 5.10: em cima (dano, reação, debuff) nasce acima da cabeça, livre da seta da vez,
          // e empilha para cima. Embaixo (cura, escudo, buff): 5 px abaixo da borda, empilha para baixo.
          const top = t.below ? cy + r + 5 + stack.indexOf(t) * 24 : cy - r - 16 - (stack.length - 1 - stack.indexOf(t)) * 28
          return (
            <div key={t.id} className={(t.below ? 'vtt-toast-below' : 'vtt-toast') + ' vtt-toast-halo pointer-events-none absolute z-40 whitespace-nowrap font-body font-semibold tracking-wide ' + (t.small ? 'text-lg short:text-base' : 'text-[29px] leading-none short:text-[23px]')}
              style={{ left: mapRect.x + tk.x * mapRect.w, top, color: t.color }}>
              {t.gradient
                ? <span style={{ backgroundImage: `linear-gradient(90deg, ${t.gradient[0]}, ${t.gradient[1]})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{t.text}</span>
                : t.text}
            </div>
          )
        })}

        {/* Vez: mira branca giratória (anel em 4 arcos + duas setas). Todos veem; acompanha o arraste. */}
        {currentToken && (
          <div ref={markerRef} className="vtt-turn-marker pointer-events-none absolute z-30" style={{ left: mapRect.x + currentToken.x * mapRect.w, top: mapRect.y + currentToken.y * mapRect.h, width: (markerR + 4) * 2.5, height: (markerR + 4) * 2.5 }} aria-hidden>
            <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" style={{ filter: 'drop-shadow(0 0 3px rgba(255,255,255,0.6))' }}>
              <circle className="vtt-turn-spin" cx="50" cy="50" r="40" fill="none" stroke="#ffffff" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray="45.8 17" />
              <path d="M43 0h14l-7 8z M43 100h14l-7-8z" fill="#ffffff" />
            </svg>
          </div>
        )}

        {/* Alvo escolhido: mira se formando (colchetes fecham sobre o token e ficam respirando). */}
        {selectedToken && (
          <div key={selectedId} className="vtt-reticle pointer-events-none absolute z-20" aria-hidden style={{ color: selectedColor, left: mapRect.x + selectedToken.x * mapRect.w, top: mapRect.y + selectedToken.y * mapRect.h, width: selectedR * 2 + 22, height: selectedR * 2 + 22 }}>
            <div className="vtt-reticle-breathe relative h-full w-full">
              <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-current" />
              <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-current" />
              <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-current" />
              <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-current" />
              <span className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 -translate-y-1 bg-current" />
              <span className="absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 translate-y-1 bg-current" />
              <span className="absolute left-0 top-1/2 h-0.5 w-2 -translate-x-1 -translate-y-1/2 bg-current" />
              <span className="absolute right-0 top-1/2 h-0.5 w-2 translate-x-1 -translate-y-1/2 bg-current" />
            </div>
          </div>
        )}

        {/* Toque num retrato da fila: pulso sobre o token no mapa. */}
        {pingToken && (
          <div key={pingId} className="vtt-ping pointer-events-none absolute z-20 rounded-full border-2 border-white" style={{ left: mapRect.x + pingToken.x * mapRect.w, top: mapRect.y + pingToken.y * mapRect.h, width: pingR * 2 + 16, height: pingR * 2 + 16 }} aria-hidden />
        )}

        {/* 3.5: emotes em cima dos tokens. */}
        {emotes.bubbles.map((b) => {
          const tk = tokenAt(b.participantId)
          if (!tk) return null
          const p = participantsById.get(b.participantId)
          const r = tokenRadius(mapRect.w, p?.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemies.tier ?? null : null)
          return (
            <div key={b.id} className="vtt-emote pointer-events-none absolute z-40 rounded-2xl border border-white/20 bg-neutral-950/90 px-2.5 py-1 text-2xl leading-none shadow-lg short:text-xl"
              style={{ left: mapRect.x + tk.x * mapRect.w, top: mapRect.y + tk.y * mapRect.h - r - 46 }} aria-label={'Emote ' + b.emoji}>
              {b.emoji}
            </div>
          )
        })}

        {/* 3.5: caneta (centro do topo). */}
        <VttPen battleId={battle.id} isMaster={masterView} userId={userId} mapRect={mapRect} hud={hud} />

        {/* 3.5: ficha rápida do token tocado: vida, energia e efeitos. */}
        {infoId && (() => {
          const tk = tokenAt(infoId)
          const t = targets.get(infoId)
          const p = participantsById.get(infoId)
          if (!tk || !t || !p) return null
          const c = p.character_id ? charactersById[p.character_id] : null
          const fx = fxByParticipant.get(infoId)
          const owner = p.summoner_participant_id ? nameOfP(p.summoner_participant_id) : null
          const px = mapRect.x + tk.x * mapRect.w, py = mapRect.y + tk.y * mapRect.h
          const r = tokenRadius(mapRect.w, p.enemy_instance_id ? instancesById[p.enemy_instance_id]?.enemies.tier ?? null : null)
          const flip = px > stageW * 0.6
          return (
            <div className={'vtt-summary pointer-events-auto absolute z-30 w-72 rounded-2xl border p-4 shadow-2xl short:w-60 short:p-2.5 ' + hud + ' ' + (p.side === 'inimigo' ? 'border-red-500/40' : 'border-sky-500/40')}
              style={{ left: flip ? px - r - 12 : px + r + 12, top: Math.max(8, Math.min(stageH - 300, py - 60)), transform: flip ? 'translateX(-100%)' : undefined }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-title text-lg font-bold text-white short:text-base">{p.name}</p>
                  <p className="font-body text-[11px] text-neutral-400">{owner ? 'Invocação de ' + owner + (p.summon_turns ? ' · sai em ' + p.summon_turns + (p.summon_turns === 1 ? ' passada' : ' passadas') + ' de vez' : '') : p.side === 'inimigo' ? 'Inimigo' : 'Aliado'}</p>
                </div>
                <button onClick={() => setInfoId(null)} aria-label="Fechar" className="text-neutral-400 hover:text-white"><X size={14} /></button>
              </div>
              <div className="mt-2">
                <div className="flex justify-between font-body text-sm text-neutral-400"><span>Vida</span><span className="tabular-nums font-semibold text-white">{Math.max(0, t.hpCurrent)}/{t.hpMax}</span></div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-neutral-800"><div className={'h-full ' + (p.side === 'inimigo' ? 'bg-red-500' : 'bg-emerald-400')} style={{ width: pct(t.hpCurrent, t.hpMax) }} /></div>
              </div>
              {t.shield && <ShieldBar shield={t.shield} detailed />}
              {c && (
                <div className="mt-1.5">
                  <div className="flex justify-between font-body text-sm text-neutral-400"><span>Energia</span><span className="tabular-nums font-semibold text-white">{c.ep_current}/{charEpMax(c)}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-800"><div className="h-full bg-sky-400" style={{ width: pct(c.ep_current, charEpMax(c)) }} /></div>
                </div>
              )}
              {fx && (fx.effects.length > 0 || fx.marks.length > 0 || fx.particles.size > 0)
                ? <div className="mt-2 border-t border-neutral-800 pt-1.5">
                    <p className="font-body text-[11px] text-neutral-500">Status</p>
                    <FxRow fx={fx} showEffects />
                    <ul className="mt-1 space-y-0.5">
                      {fx.effects.map((e) => {
                        const l = effectLabel(e), d = effectDuration(e)
                        return <li key={e.id} title={d?.title} className="flex justify-between gap-2 font-body text-xs"><span style={{ color: l.color }}>{l.text}</span>{d && <span className="text-neutral-500">{d.text}</span>}</li>
                      })}
                    </ul>
                  </div>
                : <p className="mt-2 font-body text-[11px] text-neutral-500">Sem efeitos ativos</p>}
              {!outgoingSwap && myParticipant && swapAllies.some((a) => a.id === infoId) && (
                <button onClick={() => { setInfoId(null); setSelectedId(null); void requestSwap(battle.id, myParticipant.id, infoId).then((err) => setNotice(err ?? 'Pedido de troca enviado para ' + p.name)) }}
                  className="mt-3 min-h-9 w-full rounded-lg border border-violet-400/60 font-body text-xs font-semibold text-violet-200 transition-colors hover:bg-violet-500/15 hover:text-white">
                  Pedir troca de turno
                </button>
              )}
              {canBreakFree(infoId) && (
                <button onClick={() => void breakFree(infoId)} disabled={busy} title={breakTitle(infoId)}
                  className="mt-3 min-h-9 w-full rounded-lg border border-pink-400/60 font-body text-xs text-pink-200 transition-colors hover:bg-pink-500/15 hover:text-white disabled:opacity-50">
                  Tentar se soltar
                </button>
              )}
              {reactableEnemies.some((e) => e.id === infoId) && (
                <button onClick={() => void doReact(infoId)}
                  className="mt-3 min-h-9 w-full rounded-lg border border-amber-400/60 font-body text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/15 hover:text-white">
                  Reagir com {p.name}
                </button>
              )}
            </div>
          )
        })()}

        {/* Esquerda: fila de turnos. */}
        <div data-hud className="pointer-events-none absolute left-3 top-3 z-20 short:left-1.5 short:top-1.5">
          <VttTurnQueue order={queue} turnIndex={turnIndex} round={battle.round_number} onPick={pickInQueue} reactors={queueReactors}
            onEndReactor={masterView ? (id) => void endReaction(id) : undefined} />
        </div>

        {/* Centro do topo: avisos (a fila de reação fica ao lado de quem está na vez, na fila de turnos). */}
        {notice && (
          <p role="status" className={'pointer-events-none absolute left-1/2 z-30 max-w-[60%] -translate-x-1/2 rounded-full px-4 py-1.5 text-center font-body text-sm text-amber-200 short:px-3 short:py-1 short:text-xs ' + 'top-14 short:top-11 ' + hud}>{notice}</p>
        )}

        {/* Direita do topo: controles e inimigos. */}
        <div data-hud className="pointer-events-none absolute right-3 top-3 z-20 flex max-h-[60%] max-w-[45%] flex-col items-end gap-1 short:right-1.5 short:top-1.5 short:gap-0.5">
          <div className="mb-1 flex flex-wrap items-center justify-end gap-1.5">
          {isMestre && myParticipant && (
            <button onClick={switchMode} title={masterView ? 'Ver a mesa como jogador' : 'Voltar aos controles de mestre'}
              className={'pointer-events-auto h-10 max-w-60 truncate rounded-full border border-violet-400/70 px-4 font-body text-sm font-semibold text-violet-100 transition-colors hover:text-white short:h-8 short:max-w-44 short:px-3 short:text-xs ' + hud}>
              Jogar como {masterView ? charactersById[myParticipant.character_id ?? '']?.name ?? myParticipant.name : 'Mestre'}
            </button>
          )}
          {masterView && (
            <button onClick={endBattle} disabled={busy} className={'pointer-events-auto h-10 whitespace-nowrap rounded-full border border-red-500/70 px-4 font-body text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15 hover:text-white disabled:opacity-50 short:h-8 short:px-3 short:text-xs ' + hud}>Encerrar combate</button>
          )}
          <div className={'pointer-events-auto flex items-center rounded-full border border-neutral-800 ' + hud}>
            <VttMusic isMaster={masterView} hud={hud} battleId={battle.id} startedAt={battle.music_started_at ?? null} onChange={(v) => patchBattle({ music_started_at: v })} />
            <button onClick={toggleFullscreen} title={isFull ? 'Sair da tela cheia' : 'Tela cheia (F11)'} aria-label={isFull ? 'Sair da tela cheia' : 'Tela cheia'} className="rounded-full p-2.5 text-neutral-300 transition-colors hover:text-white short:p-1.5">
              {isFull ? <Minimize size={17} /> : <Maximize size={17} />}
            </button>
            <Link to={masterView ? '/player/mestre' : '/player/painel'} aria-label="Sair da mesa" title="Sair da mesa" className="rounded-full p-2.5 text-neutral-400 transition-colors hover:text-white short:p-1.5"><ArrowLeft size={17} /></Link>
          </div>
          </div>
          {/* Cards dos inimigos: vida, partículas, marcas e (para quem pode ver) efeitos. Rola se forem muitos. */}
          <div className="pointer-events-auto flex min-h-0 flex-col items-end gap-1 overflow-y-auto short:gap-0.5" style={{ scrollbarWidth: 'none' }}>
            {enemies.map((p) => {
              const t = targets.get(p.id)
              const down = !!t && t.hpCurrent <= 0
              return (
                <div key={p.id} className={'flex items-start gap-2 rounded-lg border px-2.5 py-1.5 short:gap-1.5 short:px-1.5 short:py-1 ' + hud + ' ' + (currentId === p.id ? 'border-violet-400' : 'border-red-500/30') + (down ? ' opacity-40' : '')}>
                  <div className="flex min-w-[120px] flex-col items-end short:min-w-[96px]">
                    <p className="max-w-[160px] truncate font-body text-[13px] text-neutral-100 short:text-[12px]">{p.name}</p>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-neutral-800">
                      <div className="h-full bg-red-500 transition-[width] duration-500" style={{ width: t ? pct(t.hpCurrent, t.hpMax) : '0%' }} />
                    </div>
                    {t?.shield && <ShieldBar shield={t.shield} />}
                    {/* 3.5: vida em números para todos (3.1: inimigo não gasta energia). */}
                    {t && <p className="mt-0.5 font-body text-[11px] tabular-nums text-neutral-400">{t.hpCurrent}/{t.hpMax} PV</p>}
                    <FxRow fx={cardFx(p.id)} showEffects />
                  </div>
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-red-400/50 bg-neutral-900 short:h-7 short:w-7">
                    <HudPortrait url={t?.portraitUrl ?? null} name={p.name} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Base: o grupo numa linha só e, ao lado, o card de ação (horizontal) quando há alvo. */}
        <div data-hud className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex items-end gap-2 short:bottom-1.5 short:left-1.5 short:right-1.5 short:gap-1.5">
        <div className="flex shrink-0 flex-nowrap items-end gap-1.5 short:gap-1">
          {allies.filter((p) => masterView || !isOffline(p.id)).map((p) => {
            const t = targets.get(p.id)
            const c = p.character_id ? charactersById[p.character_id] : null
            const mine = p.id === myParticipant?.id
            const acting = currentId === p.id
            const down = !!t && t.hpCurrent <= 0
            // Muitos aliados (ou card de ação aberto): os demais viram retrato com vida, sem quebrar linha.
            if (!mine && !acting && (allies.length > 3 || panelOpen)) {
              return (
                <div key={p.id} title={p.name + (t ? ` · ${t.hpCurrent}/${t.hpMax} PV` : '')} className={'flex flex-col items-center gap-1 rounded-[3px] border border-white/10 p-1 ' + hud + (down ? ' opacity-40' : '')}>
                  <div className="h-8 w-8 overflow-hidden rounded-full border border-neutral-600 bg-neutral-900 short:h-6 short:w-6">
                    <HudPortrait url={t?.portraitUrl ?? null} name={p.name} />
                  </div>
                  <div className="h-1 w-8 overflow-hidden rounded-full bg-neutral-800 short:w-6">
                    <div className="h-full bg-emerald-400 transition-[width] duration-500" style={{ width: t ? pct(t.hpCurrent, t.hpMax) : '0%' }} />
                  </div>
                </div>
              )
            }
            return (
              <div key={p.id} className={'flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-transform duration-300 short:gap-1.5 short:px-1.5 short:py-1 ' + hud + ' ' + (acting ? '-translate-y-1 border-violet-400' : mine ? 'border-sky-500/60' : 'border-neutral-800') + (down ? ' opacity-40' : '')}>
                <div className={'overflow-hidden rounded-full border bg-neutral-900 ' + (mine ? 'h-10 w-10 border-sky-400/70 short:h-8 short:w-8' : 'h-8 w-8 border-neutral-600 short:h-6 short:w-6')}>
                  <HudPortrait url={t?.portraitUrl ?? null} name={p.name} />
                </div>
                <div className={mine ? 'min-w-[112px] short:min-w-[92px]' : 'min-w-[72px] short:min-w-[56px]'}>
                  <p className="truncate font-body text-[12px] text-neutral-200">{p.name}</p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800">
                      <div className="h-full bg-emerald-400 transition-[width] duration-500" style={{ width: t ? pct(t.hpCurrent, t.hpMax) : '0%' }} />
                    </div>
                    {t && <span className="font-body text-[11px] tabular-nums text-neutral-400">{t.hpCurrent}</span>}
                  </div>
                  {c && (
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-neutral-800">
                        <div className="h-full bg-sky-400 transition-[width] duration-500" style={{ width: pct(c.ep_current, charEpMax(c)) }} />
                      </div>
                      <span className="font-body text-[11px] tabular-nums text-neutral-400">{c.ep_current}</span>
                    </div>
                  )}
                  <FxRow fx={cardFx(p.id)} showEffects />
                </div>
              </div>
            )
          })}
        </div>
        {panelOpen && selectedTarget && (
          <div className="pointer-events-auto min-w-0">
            <VttActionPanel
              target={selectedTarget}
              actorSide={actingParticipant?.side ?? 'aliado'}
              actorLabel={actingParticipant?.name ?? ''}
              reaction={!!reactorId}
              abilities={summonPhase && !reactorId ? [] : abilities}
              epCurrent={actorEpCurrent}
              locked={actorLock}
              epMax={actorEpMax}
              cooldowns={actorChar ? [] : cooldowns}
              currentRound={battle.round_number - (overloaded && !actorChar ? 1 : 0)}
              vitalUsed={vitalUsed}
              supremaUsed={supremaUsed}
              costMult={overloaded ? 1.25 : 1}
              busy={busy}
              particles={selectedParticles}
              basicAvailable={actorLock !== 'acao' && (!!reactorId || !summonPhase)}
              summons={reactorId ? [] : summonsReady}
              onSummonAttack={summonAttack}
              onUse={runAction}
              onClose={() => setSelectedId(null)}
            />
          </div>
        )}
        </div>

        {/* Base direita: ações do turno (como os botões de habilidade do Star Rail). */}
        {showCluster && (
          <div data-hud className="pointer-events-none absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2 short:bottom-1.5 short:right-1.5 short:gap-1.5">
            {/* Testar traço: sempre disponível (o jogador usa o próprio personagem, inclusive fora da vez). */}
            {traitsOpen && !diceLocked && (canAct || (!masterView && !!myParticipant)) && (
              <div className={'pointer-events-auto flex flex-col items-stretch gap-1 rounded-xl border border-neutral-800 p-1.5 ' + hud}>
                {TRAIT_KEYS.map((k) => (
                  <button key={k} onClick={() => { rollTrait(k); setTraitsOpen(false) }} className="rounded-lg px-3 py-1.5 text-left font-body text-xs text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white short:py-1">
                    {TRAIT_LABEL[k]}
                  </button>
                ))}
              </div>
            )}
            {emoteOpen && emotePid && (
              <div className={'pointer-events-auto grid grid-cols-6 gap-1 rounded-xl border border-neutral-800 p-1.5 ' + hud}>
                {EMOTES.map((em) => (
                  <button key={em} onClick={() => { emotes.send(emotePid, em); setEmoteOpen(false) }} className="rounded-lg p-1 text-xl leading-none transition-transform hover:scale-125" aria-label={'Enviar ' + em}>{em}</button>
                ))}
              </div>
            )}
            {/* Mestre: escolhe quem reage (inimigos e aliados sem jogador). */}
            {reactOpen && masterView && (
              <div className={'pointer-events-auto flex max-h-56 flex-col items-stretch gap-1 overflow-y-auto rounded-xl border border-amber-400/40 p-1.5 ' + hud}>
                {reactableEnemies.length
                  ? reactableEnemies.map((p) => (
                    <button key={p.id} onClick={() => void doReact(p.id)} className="min-h-9 rounded-lg px-3 py-1.5 text-left font-body text-sm text-neutral-300 short:min-h-0 short:text-xs transition-colors hover:bg-neutral-800 hover:text-white short:py-1">{p.name}{reactions.total(p.id) > 1 && ` ${reactions.left(p.id)}/${reactions.total(p.id)}`}</button>
                  ))
                  : <p className="px-3 py-1.5 font-body text-xs text-neutral-500">Todos já reagiram nesta rodada</p>}
              </div>
            )}
            <div className="pointer-events-auto flex items-end gap-2">
              {stuckId && (
                <button onClick={() => void breakFree(stuckId)} disabled={busy} title={breakTitle(stuckId)}
                  className={'h-11 whitespace-nowrap rounded-full border border-pink-400/60 px-3.5 font-body text-sm text-pink-200 transition-colors hover:text-white disabled:opacity-50 short:h-9 ' + hud}>
                  Tentar se soltar
                </button>
              )}
              {!masterView && myParticipant && battle && (
                <SwapMenu battleId={battle.id} fromId={myParticipant.id} allies={swapAllies} hud={hud} nameOf={nameOfP} onError={setNotice}
                  pending={outgoingSwap} />
              )}
              {(masterView || myParticipant) && (
                <button onClick={() => { if (masterView) { setReactOpen((v) => !v); setTraitsOpen(false) } else if (myParticipant) void doReact(myParticipant.id) }}
                  disabled={!masterView && !canReactMine}
                  title={masterView ? 'Escolher quem reage' : myLocked ? 'Incapacitado: tente se soltar' : canReactMine ? 'Reagir (custa ' + reactEnergy(myParticipant!.id).cost + ' PE · ' + reactions.teamLeft(myParticipant!.id) + '/' + reactions.teamTotal(myParticipant!.id) + ' da equipe nesta rodada)' : myParticipant && !hasReactEnergy(myParticipant.id) ? 'Energia insuficiente para reagir (' + reactEnergy(myParticipant.id).cost + ' PE)' : (myParticipant && reactions.why(myParticipant.id)) || 'Sem reação agora'} aria-label="Reagir"
                  className={'flex h-11 items-center gap-2 rounded-full border px-3.5 font-body text-sm transition-colors disabled:opacity-40 short:h-9 ' + hud + ' ' + (reactOpen ? 'border-amber-400 text-amber-200' : 'border-amber-500/50 text-amber-300 hover:text-amber-100')}>
                  {!masterView && myLocked ? <Lock size={16} className="text-red-500" /> : <Zap size={16} fill="currentColor" />} Reagir
                  {!masterView && myParticipant && <span className="tabular-nums text-amber-200/80" aria-label="Reações da equipe nesta rodada">{reactions.teamLeft(myParticipant.id)}/{reactions.teamTotal(myParticipant.id)}</span>}
                </button>
              )}
              {emotePid && (
                <button onClick={() => { setEmoteOpen((v) => !v); setTraitsOpen(false); setReactOpen(false) }} disabled={emotes.remaining > 0} aria-expanded={emoteOpen}
                  title={emotes.remaining > 0 ? 'Emotes em recarga: ' + emotes.remaining + ' s' : 'Emotes (3 seguidos, depois 20 s de recarga)'} aria-label="Emotes"
                  className={'flex h-11 min-w-11 items-center justify-center rounded-full border px-2 text-lg leading-none transition-colors disabled:opacity-60 short:h-9 short:min-w-9 ' + hud + ' ' + (emoteOpen ? 'border-violet-400' : 'border-neutral-700 hover:border-neutral-500')}>
                  {emotes.remaining > 0 ? <span className="font-body text-xs tabular-nums text-neutral-300">{emotes.remaining}s</span> : '😀'}
                </button>
              )}
              {(canAct || (!masterView && myParticipant)) && (
                <button onClick={() => { setTraitsOpen((v) => !v); setReactOpen(false); setEmoteOpen(false) }} disabled={diceLocked} aria-expanded={traitsOpen} title={diceLocked ? 'Incapacitado: não pode rolar' : 'Testar traço'} aria-label="Testar traço" className={'flex h-11 w-11 items-center justify-center rounded-full border transition-colors disabled:border-red-500/60 short:h-9 short:w-9 ' + hud + ' ' + (traitsOpen ? 'border-violet-400 text-white' : 'border-neutral-700 text-neutral-300 hover:text-white')}>
                  {diceLocked ? <Lock size={18} className="text-red-500" /> : <Dices size={18} />}
                </button>
              )}
              {/* 2.6: só o mestre passa o turno (o servidor também barra). */}
              {masterView && (
                <button onClick={nextTurn} disabled={busy} className="h-11 rounded-full bg-white px-5 font-body text-sm font-semibold text-neutral-950 shadow-lg transition-transform active:scale-95 disabled:opacity-50 short:h-9 short:px-4 short:text-xs">
                  {summonPhase ? 'Encerrar invocações' : 'Próximo turno'}
                </button>
              )}
            </div>
            {reactorId
              ? <p className={'flex items-center gap-3 rounded-full border border-amber-400/50 py-1 pl-4 pr-1 font-body text-sm text-amber-200 short:gap-2 short:pl-3 short:text-xs ' + hud}>
                  {myQueuePos > 0
                    ? `Você é o ${myQueuePos + 1}º na fila · ${nameOfP(headId ?? '')} age primeiro${actorStuck ? '' : ' · já pode mover'}`
                    : (masterView ? actingParticipant?.name + ' reagindo' : 'Reagindo') + ': ' + (actorLock === 'acao' ? 'incapacitado' : '1 ação (básico ou habilidade)' + (actorStuck ? '' : ' · pode mover'))}
                  <button onClick={() => void endReaction(reactorId)} className="pointer-events-auto h-9 rounded-full border border-amber-300/70 px-4 font-semibold text-white transition-colors hover:bg-amber-400/20 short:h-7 short:px-3">Desistir</button>
                </p>
              : currentIsPlayers
              ? <p className={'flex items-center gap-3 rounded-full border py-1 pl-4 pr-1 font-body text-sm short:gap-2 short:pl-3 short:text-xs ' + hud + ' ' + (assumed ? 'border-violet-400/60 text-violet-200' : 'border-neutral-800 text-neutral-300')}>
                  {assumed ? 'Controlando ' : 'Assistindo · ' + (summonPhase ? 'invocações de ' : 'vez de ')}{currentParticipant?.name}{currentId && isOffline(currentId) ? ' (fora da mesa)' : ''}
                  {assumed && actorLock ? (actorLock === 'acao' ? ' · incapacitado' : ' · silenciado') : ''}
                  {currentId === myParticipant?.id
                    ? <button onClick={switchMode} className="pointer-events-auto h-9 rounded-full bg-violet-500 px-4 font-semibold text-white transition-colors hover:bg-violet-400 short:h-7 short:px-3">Jogar como {currentParticipant?.name}</button>
                    : <button onClick={toggleAssume} className={'pointer-events-auto h-9 rounded-full px-4 font-semibold transition-colors short:h-7 short:px-3 ' + (assumed ? 'border border-violet-300/70 text-white hover:bg-violet-500/20' : 'bg-violet-500 text-white hover:bg-violet-400')}>{assumed ? 'Soltar controle' : 'Assumir turno'}</button>}
                </p>
              : summonPhase
              ? <p className="rounded-full border border-violet-400/50 bg-neutral-950/80 px-4 py-1.5 font-body text-sm text-violet-200 short:px-3 short:py-1 short:text-xs">Turno das invocações de {nameOfP(summonPhase)}{canAct ? ' · toque num alvo para atacar' : ''}</p>
              : !canAct
              ? <p className={'rounded-full border border-neutral-800 px-4 py-1.5 font-body text-sm text-neutral-400 short:px-3 short:text-xs ' + hud}>
                  Vez de <span className="text-neutral-200">{currentParticipant?.name ?? '-'}</span>{currentId && isOffline(currentId) ? ' (fora da mesa)' : ''}
                </p>
              : masterView && currentId && isOffline(currentId)
              ? <p className="rounded-full border border-amber-400/50 bg-neutral-950/80 px-4 py-1.5 font-body text-sm text-amber-300 short:px-3 short:py-1 short:text-xs">{currentParticipant?.name} está fora da mesa: passe o turno</p>
              : actorLock || actorStuck
              ? <p className="rounded-full border border-pink-400/50 bg-neutral-950/80 px-4 py-1.5 font-body text-sm text-pink-300 short:px-3 short:py-1 short:text-xs">{actorLock === 'acao' ? 'Incapacitado: não age nem se move' : actorLock === 'habilidade' ? 'Silenciado: só ataque básico' : 'Preso: age, mas não se move'}</p>
              : !masterView && <p className="rounded-full bg-neutral-950/70 px-2 py-0.5 font-body text-[11px] text-neutral-400 short:hidden">Toque num alvo para agir · até 5 ações</p>}
          </div>
        )}

        {/* Teste de traço: um card só, com quem testou, os dados (o maior em destaque) e o total. */}
        {traitRoll && (
          <div className="pointer-events-auto absolute left-1/2 top-24 z-30 -translate-x-1/2 short:top-20">
            <button key={traitRoll.id} onClick={() => setTraitRoll(null)} className={'vtt-summary block rounded-xl border px-4 py-2.5 text-center short:px-3 short:py-1.5 ' + hud + ' ' + (traitRoll.crit ? 'border-amber-400/70' : traitRoll.fumble ? 'border-red-500/60' : 'border-neutral-700')}>
              <p className="font-body text-[11px] uppercase tracking-wide text-neutral-400">{traitRoll.who} · {traitRoll.trait}</p>
              <div className="mt-1.5 flex items-center justify-center gap-3 short:mt-1">
                <div className="flex flex-wrap justify-center gap-1">
                  {traitRoll.rolls.map((v, i) => (
                    <span key={i} className={'flex h-7 w-7 items-center justify-center rounded-md border font-title text-sm tabular-nums short:h-6 short:w-6 ' + (i === traitRoll.rolls.indexOf(traitRoll.kept) ? 'border-violet-400 bg-violet-500/20 text-white' : 'border-neutral-800 text-neutral-500')}>{v}</span>
                  ))}
                </div>
                <span className="font-body text-xs text-neutral-500">{traitRoll.modifier >= 0 ? '+' : '−'}{Math.abs(traitRoll.modifier)}</span>
                <span className={'font-title text-3xl font-bold tabular-nums short:text-2xl ' + (traitRoll.crit ? 'text-amber-300' : traitRoll.fumble ? 'text-red-400' : 'text-white')}>{traitRoll.total}</span>
              </div>
              {(traitRoll.crit || traitRoll.fumble) && <p className={'mt-1 font-body text-[11px] font-semibold ' + (traitRoll.crit ? 'text-amber-300' : 'text-red-400')}>{traitRoll.crit ? 'Crítico!' : 'Falha crítica'}</p>}
            </button>
          </div>
        )}

        {/* Habilidade em área: círculo no mapa, alvos marcados e confirmação. */}
        {areaPick && areaInfo && (
          <>
            <div className="pointer-events-none absolute z-20 rounded-full border-2 border-dashed border-violet-300 bg-violet-500/15 transition-[left,top] duration-150" aria-hidden
              style={{ left: mapRect.x + areaPick.cx * mapRect.w - areaInfo.radiusPx, top: mapRect.y + areaPick.cy * mapRect.h - areaInfo.radiusPx, width: areaInfo.radiusPx * 2, height: areaInfo.radiusPx * 2 }} />
            {areaInfo.inside.map((id) => {
              const tk = tokenAt(id)
              if (!tk) return null
              const inst = participantsById.get(id)?.enemy_instance_id
              const r = tokenRadius(mapRect.w, inst ? instancesById[inst]?.enemies.tier ?? null : null) + 7
              return <div key={id} className="pointer-events-none absolute z-20 rounded-full border-2 border-violet-300" aria-hidden style={{ left: mapRect.x + tk.x * mapRect.w - r, top: mapRect.y + tk.y * mapRect.h - r, width: r * 2, height: r * 2 }} />
            })}
            <div className={'pointer-events-auto absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-violet-400/60 py-1.5 pl-4 pr-1.5 font-body text-xs text-neutral-300 short:bottom-1.5 ' + hud}>
              <span className="whitespace-nowrap"><span className="text-white">{areaPick.ability.abilities.name}</span> · {areaInfo.inside.length} {areaInfo.inside.length === 1 ? 'alvo' : 'alvos'}<span className="short:hidden"> · toque no mapa para mover</span></span>
              <button onClick={() => setAreaPick(null)} className="rounded-full px-2 py-1 text-neutral-400 hover:text-white">Cancelar</button>
              <button disabled={busy || !areaInfo.inside.length} onClick={() => {
                const primary = selectedId && areaInfo.inside.includes(selectedId) ? selectedId : areaInfo.inside[0]
                void runAction(areaPick.ability, areaPick.pontoVital, areaPick.estourar, { primary, extras: areaInfo.inside.filter((id) => id !== primary) })
              }} className="rounded-full bg-white px-4 py-1.5 font-semibold text-neutral-950 disabled:opacity-40">Lançar</button>
            </div>
          </>
        )}

      </div>
    </div>
  )
}
