import { ITEM_TRAITS, describeTraitBonuses, emptyItemBonuses, type ItemBonuses, type ItemTraitId } from './items'

// Perícias (Beta 4.5): narrativas (sem números) ou com buff, que soma sempre nos
// atributos. A soma por personagem vem pronta do banco (characters.skill_bonuses).
export const SKILL_BUFF_MAX = 3

/** O tipo da perícia define quanto ela soma no traço escolhido. */
export const SKILL_TIERS = [
  { amount: 1, label: 'Comum' },
  { amount: 2, label: 'Especial' },
  { amount: 3, label: 'Suprema' },
] as const

export function skillTierLabel(buffs: SkillBuffs): string {
  const amount = Math.max(0, ...Object.values(buffs))
  return SKILL_TIERS.find((t) => t.amount === amount)?.label ?? 'Narrativa'
}

export type SkillBuffs = Partial<Record<ItemTraitId, number>>
export type SkillInput = { name: string; description: string; buffs: SkillBuffs }

const TRAIT_IDS = ITEM_TRAITS.map((t) => t.id)
const asRecord = (raw: unknown) => (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

/** Lê skills_passive.definition. Vazio = perícia narrativa. */
export function parseSkillBuffs(definition: unknown): SkillBuffs {
  const source = asRecord(asRecord(definition).buffs)
  const buffs: SkillBuffs = {}
  for (const id of TRAIT_IDS) {
    const value = source[id]
    if (typeof value === 'number' && value >= 1) buffs[id] = Math.min(SKILL_BUFF_MAX, Math.floor(value))
  }
  return buffs
}

export function describeSkillBuffs(buffs: SkillBuffs): string {
  return describeTraitBonuses({ ...emptyItemBonuses(), ...buffs })
}

/** Lê characters.skill_bonuses (soma de todas as perícias do personagem). */
export function parseSkillBonuses(raw: unknown): ItemBonuses {
  const source = asRecord(raw)
  const total = emptyItemBonuses()
  for (const id of TRAIT_IDS) if (typeof source[id] === 'number') total[id] = source[id] as number
  return total
}

/** Soma os bônus das perícias nos atributos base. */
export function withSkillBonuses<T extends ItemBonuses & { skill_bonuses?: unknown }>(row: T): T {
  const bonuses = parseSkillBonuses(row.skill_bonuses)
  const out = { ...row }
  for (const id of TRAIT_IDS) (out as ItemBonuses)[id] = row[id] + bonuses[id]
  return out
}
