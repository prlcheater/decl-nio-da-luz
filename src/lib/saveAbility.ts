import { supabase } from './supabase'
import type { AbilityInput } from '@/components/AbilityBuilder'
import { isCombatSupported, validateDefinition } from './abilityDefinition'

const OWNER = { character: ['character_abilities', 'character_id'], enemy: ['enemy_abilities', 'enemy_id'] } as const

export async function saveAbility(ownerType: 'character' | 'enemy', ownerId: string, value: AbilityInput): Promise<void> {
  const problem = validateDefinition(value.definition)
  if (problem) throw new Error(problem)
  const { data, error } = await supabase.rpc('create_structured_ability', {
    p_owner_type: ownerType, p_owner_id: ownerId, p_name: value.name, p_description: value.description,
    p_tier: value.tier, p_level: value.level, p_definition: value.definition,
  })
  if (error) throw new Error('Não foi possível salvar a habilidade: ' + error.message)
  if (value.icon && data) await supabase.from('abilities').update({ icon: value.icon }).eq('id', data as string)
}

/** Edição pelo mestre (RLS: só o mestre escreve em abilities e nos vínculos). */
export async function updateAbility(ownerType: 'character' | 'enemy', ownerId: string, abilityId: string, value: AbilityInput): Promise<void> {
  const problem = validateDefinition(value.definition)
  if (problem) throw new Error(problem)
  const kind = value.definition.effects[0].kind
  const { error } = await supabase.from('abilities').update({
    name: value.name, description: value.description || null, type: value.tier,
    tipo_efeito: ['dano', 'cura', 'escudo'].includes(kind) ? kind : 'dano',
    definition: value.definition, combat_enabled: isCombatSupported(value.definition), icon: value.icon,
  }).eq('id', abilityId)
  if (error) throw new Error('Não foi possível salvar a habilidade: ' + error.message)
  const [table, column] = OWNER[ownerType]
  const { error: levelError } = await supabase.from(table).update({ level: value.level }).eq(column, ownerId).eq('ability_id', abilityId)
  if (levelError) throw new Error('Não foi possível salvar o nível: ' + levelError.message)
}
