import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { DifficultyId } from './diceEngine'

export type RollKind = 'teste' | 'livre'
export type RollSource = 'player' | 'npc' | 'enemy'

export type RollRecord = {
  id: string
  created_at: string
  user_id: string
  username: string
  character_id: string | null
  character_name: string | null
  enemy_id: string | null
  source: RollSource
  kind: RollKind
  label: string
  difficulty: DifficultyId | null
  rolls: number[]
  kept: number | null
  modifier: number
  total: number
  critico: boolean
  falha_critica: boolean
}

export type NewRoll = Omit<RollRecord, 'id' | 'created_at'>

const TOPIC = 'dice-feed'
type Listener = (roll: RollRecord) => void
const local = new Set<Listener>()
const remote = new Set<Listener>()

// Um canal só por aba, para ouvir e para transmitir. Antes cada rolagem abria
// (e fechava) um canal próprio com o mesmo tópico do canal de escuta.
let shared: { channel: RealtimeChannel; ready: Promise<void> } | null = null

function sharedChannel() {
  if (!shared) {
    const channel = supabase.channel(TOPIC)
    channel.on('broadcast', { event: 'roll' }, ({ payload }) => {
      // Versões antigas ainda podem mandar teste de inimigo: ignora.
      if ((payload as RollRecord)?.source === 'enemy') return
      for (const cb of remote) cb(payload as RollRecord)
    })
    const ready = new Promise<void>((resolve) => {
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve()
      })
    })
    shared = { channel, ready }
  }
  return shared
}

function releaseIfIdle() {
  if (shared && remote.size === 0) {
    void supabase.removeChannel(shared.channel)
    shared = null
  }
}

/** Inscricao local (mesma aba): o overlay aparece sem depender da rede. */
export function subscribeLocalRolls(cb: Listener): () => void {
  local.add(cb)
  return () => { local.delete(cb) }
}

/** Salva no banco, avisa a aba atual e transmite para os demais (o mestre confere). */
export async function publishRoll(input: NewRoll): Promise<void> {
  const { data } = await supabase.from('dice_rolls').insert({
    user_id: input.user_id,
    username: input.username,
    character_id: input.character_id,
    character_name: input.character_name,
    enemy_id: input.enemy_id,
    source: input.source,
    kind: input.kind,
    label: input.label,
    difficulty: input.difficulty,
    rolls: input.rolls,
    kept: input.kept,
    modifier: input.modifier,
    total: input.total,
    critico: input.critico,
    falha_critica: input.falha_critica,
  }).select().single()
  const record: RollRecord = (data as RollRecord | null) ?? { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() }
  for (const cb of local) cb(record)
  // 3.1: teste de inimigo fica só com o mestre (não vai para a mesa).
  if (record.source !== 'enemy') void broadcast(record)
}

async function broadcast(record: RollRecord) {
  const { channel, ready } = sharedChannel()
  await ready
  await channel.send({ type: 'broadcast', event: 'roll', payload: record })
  releaseIfIdle()
}

/** Recebe rolagens de outros clientes. */
export function subscribeRemoteRolls(cb: Listener): () => void {
  remote.add(cb)
  sharedChannel()
  return () => {
    remote.delete(cb)
    releaseIfIdle()
  }
}

/** Pede ao banco para remover o que passou de 2 dias (best-effort). */
export async function purgeOldRolls(): Promise<void> {
  await supabase.rpc('purge_old_dice_rolls')
}