import { CONDITION_IDS, type ConditionId } from './conditions'

// Itens (Beta 1.7): a qualidade define o degrau de bônus e os "atributos
// afetados" dizem em quais atributos o item soma. Nada marcado = item sem efeito.
//
// Para manter compatibilidade com o que já está salvo, `category` continua
// sendo a coluna usada no banco e no formulário, agora com as qualidades novas
// (regular/raro/mitico/exotico). Itens antigos (comum/epico/lendario) são
// convertidos na leitura.
export const ITEM_QUALITIES = [
  { id: 'regular', label: 'Regular', step: 0, color: '#9ca3af' },
  { id: 'raro', label: 'Raro', step: 1, color: '#3b82f6' },
  { id: 'mitico', label: 'Mítico', step: 2, color: '#a855f7' },
  { id: 'exotico', label: 'Exótico', step: 4, color: '#eab308' },
] as const

export type ItemQualityId = (typeof ITEM_QUALITIES)[number]['id']

export const ITEM_TRAITS = [
  { id: 'attack', label: 'Ataque' },
  { id: 'resistance', label: 'Resistência' },
  { id: 'agility', label: 'Agilidade' },
  { id: 'intellect', label: 'Intelecto' },
  { id: 'charisma', label: 'Carisma' },
] as const

export type ItemTraitId = (typeof ITEM_TRAITS)[number]['id']
// `element` (Beta 1.9) define quais danos contínuos a arma pode marcar — os
// padrões valem sempre; `condicoes` guarda os escolhidos pelo mestre.
// `element` (2.1) abre as Partículas: a arma só aplica se tiver elemento, e
// `particulas` diz se ela aplica as do seu elemento. O estouro é do VTT.
export type ItemDefinition = { quality: ItemQualityId; traits: ItemTraitId[]; element: string | null; condicoes: ConditionId[]; particulas: boolean }
export type ItemBonuses = Record<ItemTraitId, number>

// Categorias de antes da 1.7 (itens já salvos no banco).
const LEGACY_QUALITY: Record<string, ItemQualityId> = {
  comum: 'regular',
  epico: 'mitico',
  lendario: 'exotico',
}

const QUALITY_IDS: string[] = ITEM_QUALITIES.map((q) => q.id)
const ALL_TRAIT_IDS: ItemTraitId[] = ITEM_TRAITS.map((t) => t.id)

export function qualityMeta(id: string | null | undefined) {
  return ITEM_QUALITIES.find((q) => q.id === id) ?? ITEM_QUALITIES[0]
}

export function qualityStep(id: string | null | undefined): number {
  return qualityMeta(id).step
}

export function normalizeQuality(id: string | null | undefined): ItemQualityId {
  if (!id) return 'regular'
  if (QUALITY_IDS.includes(id)) return id as ItemQualityId
  return LEGACY_QUALITY[id] ?? 'regular'
}

export function normalizeTraits(value: unknown): ItemTraitId[] {
  if (!Array.isArray(value)) return []
  return ALL_TRAIT_IDS.filter((id) => value.includes(id))
}

/** Condições de dano contínuo salvas no item, filtradas pelo catálogo. */
export function normalizeConditions(value: unknown): ConditionId[] {
  if (!Array.isArray(value)) return []
  return CONDITION_IDS.filter((id) => value.includes(id))
}

/** Elemento da arma (Beta 1.9): null = arma sem elemento (só padrões). */
export function normalizeElement(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

// Lê o que está salvo em items.definition. Item antigo (sem definição) cai na
// qualidade convertida da categoria, sem atributos, sem elemento e sem condições.
export function parseItemDefinition(raw: unknown, category?: string | null): ItemDefinition {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const quality = normalizeQuality(typeof source.quality === 'string' ? source.quality : category ?? null)
  return {
    quality,
    traits: normalizeTraits(source.traits),
    element: normalizeElement(source.element),
    condicoes: normalizeConditions(source.condicoes),
    particulas: source.particulas === true,
  }
}

export function emptyItemBonuses(): ItemBonuses {
  return { attack: 0, resistance: 0, agility: 0, intellect: 0, charisma: 0 }
}

export function itemBonuses(raw: unknown, category?: string | null): ItemBonuses {
  const definition = parseItemDefinition(raw, category)
  const step = qualityStep(definition.quality)
  const bonuses = emptyItemBonuses()
  for (const trait of definition.traits) bonuses[trait] = step
  return bonuses
}

// Soma os bônus de tudo que está equipado (arma, vestimenta, item de classe e bolsa).
export function totalBonuses(rows: { items: { definition?: unknown; category?: string | null } | null }[]): ItemBonuses {
  const total = emptyItemBonuses()
  for (const row of rows) {
    const bonuses = itemBonuses(row.items?.definition, row.items?.category)
    for (const trait of ALL_TRAIT_IDS) total[trait] += bonuses[trait]
  }
  return total
}

export function traitLabel(id: ItemTraitId): string {
  return ITEM_TRAITS.find((t) => t.id === id)?.label ?? id
}

export function describeTraitBonuses(bonuses: ItemBonuses): string {
  return ITEM_TRAITS.filter((t) => bonuses[t.id] > 0)
    .map((t) => `+${bonuses[t.id]} ${t.label}`)
    .join(', ')
}

export function describeBonuses(raw: unknown, category?: string | null): string {
  return describeTraitBonuses(itemBonuses(raw, category))
}

export function describeQuality(id: string | null | undefined): string {
  return qualityMeta(id).label
}
