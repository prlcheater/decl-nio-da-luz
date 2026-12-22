// Tipos compartilhados do combate: linhas de tabela e o resultado das RPCs
// (combat_use_ability / combat_basic_attack / combat_next_turn).
import type { Attribute, AbilityDefinition } from './abilityDefinition'
import type { AbilityTier, EnemyTier, TipoEfeito } from './diceEngine'
import type { ShieldTipo } from './shield'

/** Reações elementais resolvidas no servidor (combat_reaction, patch 06). */
export type ReactionId = 'vaporizacao' | 'derretimento' | 'congelamento' | 'conducao' | 'alastramento' | 'germinacao'
  | 'superconducao' | 'sobrecarga' | 'tormenta' | 'nevasca' | 'tufao' | 'lamacal' | 'magma' | 'incendio'
  | 'luz_ignis' | 'luz_elix' | 'luz_galeo' | 'luz_glacis' | 'luz_marine' | 'luz_granite' | 'luz_gaia' | 'luz_umbra'

export type BattleRow = {
  id: string
  name: string | null
  status: 'setup' | 'active' | 'ended'
  round_number: number
  current_turn_index: number
  execution_test?: boolean
  // 3.5: invocador cujas invocações estão no turno provisório (null fora dele).
  summon_phase?: string | null
  /** 5.8: hora em que o mestre iniciou a música (null = em silêncio). Patch 46. */
  music_started_at?: string | null
}

export type EffectRow = {
  id: string
  target_participant_id: string
  kind: 'buff' | 'debuff' | 'barreira' | 'marca' | 'condicao'
  attribute: Attribute | ''
  amount: number
  remaining_turns: number | null
  /** 4.9: duração em turnos do próprio alvo (condições e escudo). */
  own_turns?: number | null
  element: string | null
  label: string | null
  source_participant_id: string | null
  /** Condição (ou partícula) aplicada — só nas linhas de kind = 'condicao'. */
  condition_id?: string | null
  /** Acúmulos (dano contínuo e partículas acumulam em pilha). */
  stacks?: number | null
  updated_at: string
}

export type ReactionInfo = { name: ReactionId; consumed: string; element: string; secondary: ActionEffect[] }

/** Um item de `effects` do resultado de uma ação (ou de `ticks` do turno). */
export type ActionEffect = {
  kind?: 'dano' | 'cura' | 'escudo' | 'buff' | 'debuff' | 'condicao' | 'particula' | 'invocacao' | 'energia' | 'controle' | 'purificacao' | 'reacoes' | 'soltar'
  target: string
  target_name: string
  raw?: number
  mitigation?: number
  absorbed?: number
  /** 5.11: escudo do inimigo (patch 48). */
  shield_hit?: number
  shield_after?: number
  shield_max?: number
  shield_broke?: boolean
  shield_immune?: boolean
  shield_tipo?: ShieldTipo
  shield_elemento?: string | null
  hp_loss?: number
  /** 5.0.2: vida do alvo antes do golpe, de quem era o escudo e quem aplicou o efeito por turno. */
  hp_before?: number
  barrier_source?: string | null
  source?: string | null
  /** 4.9: resistiu ao controle. */
  resisted?: boolean
  /** 4.9: tentativa de se soltar (kind = 'soltar'). */
  roll?: number
  modifier?: number
  total?: number
  success?: boolean
  healed?: number
  barrier?: number
  attribute?: Attribute
  amount?: number
  duration?: number
  hp_max?: number
  mark?: string
  mark_turns?: number
  /** Condição aplicada (itens kind = 'condicao'). */
  condition?: string
  /** 3.1: PE restaurado (energia), controle aplicado e efeitos removidos (purificação). */
  restored?: number
  state?: string
  removed?: number
  reaction?: ReactionInfo
}

export type ParticipantRow = {
  id: string
  battle_session_id: string
  character_id: string | null
  enemy_instance_id: string | null
  name: string
  side: 'aliado' | 'inimigo'
  initiative_total: number
  /** 2.8: invocação (fora da fila de turnos; age no turno de quem invocou). */
  summoner_participant_id?: string | null
  summon_tier?: string | null
  summon_hp?: number | null
  summon_hp_max?: number | null
  summon_turns?: number | null
}

export type CharacterData = {
  id: string
  user_id: string | null
  name: string
  portrait_url: string | null
  level: number
  hp_current: number
  ep_current: number
  attack: number
  resistance: number
  agility: number
  intellect: number
  charisma: number
  /** Soma das perícias (4.5). Na mesa, os atributos acima já chegam somados. */
  skill_bonuses?: unknown
}

export type EnemyDef = {
  name: string
  portrait_url: string | null
  tier: EnemyTier
  level: number
  attack: number
  resistance: number
  agility: number
  intellect: number
  charisma: number
  // 5.11: escudo (patch 48).
  shield_tipo?: ShieldTipo
  shield_elemento?: string | null
  shield_fraqueza?: string | null
  shield_max?: number
}

export type EnemyInstanceData = {
  id: string
  enemy_id: string
  status: 'active' | 'defeated'
  hp_current: number
  ep_current: number
  shield_current?: number | null
  enemies: EnemyDef
}

export type AbilityRow = {
  ability_id: string
  level: number
  abilities: { name: string; description: string | null; type: AbilityTier; tipo_efeito: TipoEfeito; definition?: AbilityDefinition | null; combat_enabled?: boolean | null; icon?: string | null }
}

export type CooldownRow = { ability_id: string; last_used_round: number }

export type Target = {
  participantId: string
  label: string
  side: 'aliado' | 'inimigo'
  kind: 'character' | 'enemy' | 'summon'
  refId: string
  portraitUrl: string | null
  hpCurrent: number
  hpMax: number
  resistance: number
  /** 5.11: escudo do inimigo, se tiver. */
  shield?: TargetShield
}

export type TargetShield = { current: number; max: number; tipo: ShieldTipo; elemento: string | null; fraqueza: string | null }
