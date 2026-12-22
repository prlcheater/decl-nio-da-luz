import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { BattleMapRow, TokenRow } from '@/lib/vttTypes'
import { withSkillBonuses } from '@/lib/skills'
import type { BattleRow, CharacterData, EffectRow, EnemyInstanceData, ParticipantRow } from '@/lib/combatTypes'

/** Linha de `battle_actions` como chega pelo Realtime (ação ou passagem de turno). */
export type ActionLogRow = {
  id: string
  actor_participant_id: string
  kind: 'ability' | 'turn'
  round_number: number
  result: Record<string, unknown>
}

const EFFECT_COLUMNS = 'id, target_participant_id, kind, attribute, amount, remaining_turns, element, label, source_participant_id, condition_id, stacks, updated_at'
/** 4.9: own_turns vem do patch 39; sem ele, cai na consulta antiga. */
async function fetchEffects(battleId: string): Promise<EffectRow[]> {
  const full = await supabase.from('battle_effects').select(EFFECT_COLUMNS + ', own_turns').eq('battle_session_id', battleId)
  const { data } = full.error ? await supabase.from('battle_effects').select(EFFECT_COLUMNS).eq('battle_session_id', battleId) : full
  return (data as unknown as EffectRow[] | null) ?? []
}

function byId<T extends { id: string }>(rows: T[]): Record<string, T> {
  return Object.fromEntries(rows.map((r) => [r.id, r] as const))
}

/** Agrupa chamadas próximas numa só (uma ação gera várias mudanças seguidas). */
function useDebounced(fn: () => void, ms: number) {
  const fnRef = useRef(fn)
  fnRef.current = fn
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => fnRef.current(), ms)
  }, [ms])
}

/**
 * Estado do combate ativo para o VTT.
 *
 * Carga completa só ao abrir, ao trocar de combate ou ao mudar participantes/mapa.
 * O resto chega pelo Realtime de forma pontual: tokens e sessão aplicam o próprio
 * payload; cada ação registrada em `battle_actions` atualiza só PV/PE e efeitos.
 */
export function useVttData(enabled: boolean, onAction: (row: ActionLogRow) => void) {
  const [battle, setBattle] = useState<BattleRow | null | undefined>(undefined)
  const [map, setMap] = useState<BattleMapRow | null>(null)
  const [tokens, setTokens] = useState<TokenRow[]>([])
  const [participants, setParticipants] = useState<ParticipantRow[]>([])
  const [charactersById, setCharactersById] = useState<Record<string, CharacterData>>({})
  const [instancesById, setInstancesById] = useState<Record<string, EnemyInstanceData>>({})
  const [effects, setEffects] = useState<EffectRow[]>([])
  // Elemento de quem tem invocação em campo (participante -> nome), para a cor da peça.
  const [summonerElement, setSummonerElement] = useState<Record<string, string>>({})
  const [fullKey, setFullKey] = useState(0)
  const reload = useCallback(() => setFullKey((k) => k + 1), [])

  const battleId = battle ? battle.id : null
  const idsRef = useRef<{ chars: string[]; insts: string[] }>({ chars: [], insts: [] })
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction
  const channelRef = useRef<RealtimeChannel | null>(null)
  // Token que este cliente está arrastando: posições remotas dele são ignoradas.
  const draggingRef = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    async function run() {
      const { data: battleRow } = await supabase
        .from('battle_sessions')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!active) return
      if (!battleRow) {
        idsRef.current = { chars: [], insts: [] }
        setBattle(null); setMap(null); setTokens([]); setParticipants([]); setEffects([])
        setCharactersById({}); setInstancesById({})
        return
      }
      const [{ data: mapRow }, { data: tokenRows }, { data: partRowsNew, error: partError }, effectRows] = await Promise.all([
        supabase.from('battle_maps').select('*').eq('battle_session_id', battleRow.id).maybeSingle(),
        supabase.from('battle_tokens').select('*').eq('battle_session_id', battleRow.id).order('z', { ascending: true }),
        supabase.from('battle_participants').select('id, battle_session_id, character_id, enemy_instance_id, name, side, initiative_total, summoner_participant_id, summon_tier, summon_hp, summon_hp_max, summon_turns').eq('battle_session_id', battleRow.id),
        fetchEffects(battleRow.id),
      ])
      // Banco ainda sem o patch 23 (colunas de invocação): cai na consulta antiga.
      const partRows = partError
        ? (await supabase.from('battle_participants').select('id, battle_session_id, character_id, enemy_instance_id, name, side, initiative_total').eq('battle_session_id', battleRow.id)).data
        : partRowsNew
      const parts = (partRows as ParticipantRow[] | null) ?? []
      const chars = parts.map((p) => p.character_id).filter((v): v is string => !!v)
      const insts = parts.map((p) => p.enemy_instance_id).filter((v): v is string => !!v)
      // Só de quem invocou: o elemento de um inimigo sem invocação não vai para o jogador.
      const owners = parts.filter((p) => parts.some((s) => s.summoner_participant_id === p.id))
      const ownerChars = owners.map((p) => p.character_id).filter((v): v is string => !!v)
      const ownerInsts = owners.map((p) => p.enemy_instance_id).filter((v): v is string => !!v)
      const [charRes, instRes, charElRes, instElRes] = await Promise.all([
        chars.length ? supabase.from('characters').select('id, user_id, name, portrait_url, level, hp_current, ep_current, attack, resistance, agility, intellect, charisma, skill_bonuses').in('id', chars) : null,
        insts.length ? supabase.from('enemy_instances').select('id, enemy_id, status, hp_current, ep_current, shield_current, enemies(name, portrait_url, tier, level, attack, resistance, agility, intellect, charisma, shield_tipo, shield_elemento, shield_fraqueza, shield_max)').in('id', insts) : null,
        ownerChars.length ? supabase.from('characters').select('id, elements(name)').in('id', ownerChars) : null,
        ownerInsts.length ? supabase.from('enemy_instances').select('id, enemies(elements(name))').in('id', ownerInsts) : null,
      ])
      if (!active) return
      idsRef.current = { chars, insts }
      setBattle(battleRow as BattleRow)
      setMap((mapRow as BattleMapRow | null) ?? null)
      setTokens((tokenRows as TokenRow[] | null) ?? [])
      const elementOf = new Map<string, string | undefined>([
        ...((charElRes?.data as unknown as { id: string; elements: { name: string } | null }[] | null) ?? []).map((c) => [c.id, c.elements?.name] as const),
        ...((instElRes?.data as unknown as { id: string; enemies: { elements: { name: string } | null } | null }[] | null) ?? []).map((i) => [i.id, i.enemies?.elements?.name] as const),
      ])
      setSummonerElement(Object.fromEntries(owners.flatMap((p) => { const el = elementOf.get(p.character_id ?? p.enemy_instance_id ?? ''); return el ? [[p.id, el]] : [] })))
      setParticipants(parts)
      setEffects((effectRows as EffectRow[] | null) ?? [])
      setCharactersById(byId(((charRes?.data as CharacterData[] | null) ?? []).map(withSkillBonuses)))
      setInstancesById(byId((instRes?.data as unknown as EnemyInstanceData[] | null) ?? []))
    }
    run()
    return () => { active = false }
  }, [fullKey, enabled])

  // Só PV/PE: as colunas que uma ação muda (sem retrato, sem traços).
  const refreshVitals = useDebounced(async () => {
    const { chars, insts } = idsRef.current
    const [charRes, instRes] = await Promise.all([
      chars.length ? supabase.from('characters').select('id, hp_current, ep_current').in('id', chars) : null,
      insts.length ? supabase.from('enemy_instances').select('id, status, hp_current, ep_current, shield_current').in('id', insts) : null,
    ])
    const charRows = (charRes?.data as Pick<CharacterData, 'id' | 'hp_current' | 'ep_current'>[] | null) ?? []
    const instRows = (instRes?.data as Pick<EnemyInstanceData, 'id' | 'status' | 'hp_current' | 'ep_current' | 'shield_current'>[] | null) ?? []
    if (charRows.length) setCharactersById((prev) => {
      const next = { ...prev }
      for (const r of charRows) if (next[r.id]) next[r.id] = { ...next[r.id], ...r }
      return next
    })
    if (instRows.length) setInstancesById((prev) => {
      const next = { ...prev }
      for (const r of instRows) if (next[r.id]) next[r.id] = { ...next[r.id], ...r }
      return next
    })
  }, 120)

  const refreshEffects = useDebounced(async () => {
    if (!battleId) return
    setEffects(await fetchEffects(battleId))
  }, 120)

  useEffect(() => {
    if (!enabled) return
    const channel = supabase.channel('vtt-' + (battleId ?? 'idle'))
    // Sessão: sem filtro, para perceber um combate novo ou encerrado.
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'battle_sessions' }, (payload) => {
      const row = payload.new as Partial<BattleRow> | undefined
      if (battleId && row && row.id === battleId && row.status === 'active') {
        setBattle((prev) => (prev ? { ...prev, ...row } : prev))
      } else {
        reload()
      }
    })
    if (battleId) {
      const filter = 'battle_session_id=eq.' + battleId
      channel
        // Movimento ao vivo: posição transmitida durante o arraste (~30 por segundo),
        // sem passar pelo banco. O banco grava só ao soltar.
        .on('broadcast', { event: 'token-move' }, ({ payload }) => {
          const { id, x, y } = payload as { id: string; x: number; y: number }
          if (draggingRef.current === id) return
          setTokens((prev) => prev.map((t) => (t.id === id ? { ...t, x, y } : t)))
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_tokens', filter }, (payload: RealtimePostgresChangesPayload<TokenRow>) => {
          if (payload.eventType === 'DELETE') {
            const gone = (payload.old as Partial<TokenRow>).id
            setTokens((prev) => prev.filter((t) => t.id !== gone))
            return
          }
          const row = payload.new
          if (draggingRef.current === row.id) return
          setTokens((prev) => {
            const i = prev.findIndex((t) => t.id === row.id)
            if (i < 0) return [...prev, row]
            const next = prev.slice()
            next[i] = row
            return next
          })
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_maps', filter }, reload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_participants', filter }, reload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_effects', filter }, refreshEffects)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'battle_actions', filter }, (payload) => {
          onActionRef.current(payload.new as ActionLogRow)
          refreshVitals()
          refreshEffects()
        })
    }
    channel.subscribe()
    channelRef.current = channel
    return () => {
      channelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [enabled, battleId, reload, refreshEffects, refreshVitals])

  /** Transmite a posição de um token (normalizada 0–1) para os outros clientes. */
  const broadcastMove = useCallback((id: string, x: number, y: number, dragging: boolean) => {
    draggingRef.current = dragging ? id : null
    void channelRef.current?.send({ type: 'broadcast', event: 'token-move', payload: { id, x, y } })
  }, [])

  const patchBattle = useCallback((patch: Partial<BattleRow>) => setBattle((prev) => (prev ? { ...prev, ...patch } : prev)), [])

  return { battle, patchBattle, broadcastMove, map, tokens, setTokens, participants, charactersById, instancesById, summonerElement, effects, reload, refreshVitals, refreshEffects }
}
