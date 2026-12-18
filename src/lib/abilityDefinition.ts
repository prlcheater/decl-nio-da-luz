import { EFEITO_STATUS_ESCALADOR, type TipoEfeito } from './diceEngine'
import { CONDITION_IDS, REMOVED_CONDITIONS, type ConditionId } from './conditions'

export const ATTRIBUTES = { attack: 'Ataque', resistance: 'Resistência', agility: 'Agilidade', intellect: 'Intelecto', charisma: 'Carisma' } as const
export type Attribute = keyof typeof ATTRIBUTES
export const EFFECTS = { dano: 'Dano', cura: 'Cura', escudo: 'Escudo', buff: 'Fortalecimento', debuff: 'Enfraquecimento', controle: 'Controle', purificacao: 'Purificação', preparacao: 'Preparação', movimento: 'Movimentação', invocacao: 'Invocação', energia: 'Energia', reacoes: 'Reações extras' } as const
export type EffectKind = keyof typeof EFFECTS
/** 5.0: saíram do formulário. Habilidade antiga que as usa continua valendo. */
export const RETIRED_KINDS: EffectKind[] = ['preparacao', 'energia']
export const STATES = ['medo', 'imobilizacao', 'silencio', 'atordoamento', 'marca', 'remover_penalidade'] as const
export const ABILITY_ELEMENTS = ['Élix', 'Gaia', 'Galeo', 'Glácis', 'Granite', 'Ignis', 'Marine', 'Umbra', 'Lexus'] as const
export type Effect = {
  kind: EffectKind
  scaler: Attribute
  element: string | null
  appliesElement: boolean
  target: 'enemy' | 'ally' | 'self'
  attribute: Attribute | null
  amount: number | null
  duration: number | null
  state: typeof STATES[number] | null
}
// `condicoes` = danos contínuos que a habilidade pode marcar no alvo (Beta 1.9).
// As listas disponíveis vêm do catálogo (`conditions.ts`): padrões sempre, mais
// as do elemento escolhido no formulário.
// `particulas` (2.1) = a habilidade aplica as Partículas do seu elemento no alvo.
// A quantidade vem do tier; o estouro é uma opção do leque de ações no VTT.
// 2.7: alcance em área. Raio em fração da largura do mapa; "mapa" pega todos do lado do alvo.
export type AbilityArea = 'pequena' | 'media' | 'grande' | 'mapa'
export const AREAS: Record<AbilityArea, { label: string; radius: number | null }> = {
  pequena: { label: 'Área pequena', radius: 0.07 },
  media: { label: 'Área média', radius: 0.12 },
  grande: { label: 'Área grande', radius: 0.2 },
  mapa: { label: 'Mapa todo', radius: null },
}
// 2.8: invocações. A quantidade vem da qualidade + nível (summonCount); duration = turnos do invocador.
// Espelha combat_summon / combat_summon_attack (patch 23).
type SummonTier = 'comum' | 'especial' | 'suprema'
const SUMMON_STEP: Record<SummonTier, number> = { comum: 4, especial: 3, suprema: 2 }
/** Máximo em campo por invocador; ao passar, saem as mais antigas (patch 37). */
export const SUMMON_MAX = 6
/** Unidades por uso: 2 + parte inteira de (nível − 1) / passo. Espelha combat_summon_count. */
export function summonCount(tier: string, level: number): number {
  const l = Math.min(10, Math.max(1, Math.trunc(level) || 1)) - 1
  return 2 + Math.floor(l / (SUMMON_STEP[tier as SummonTier] ?? SUMMON_STEP.comum))
}
export const SUMMON_PCT: Record<SummonTier, number> = { comum: 0.2, especial: 0.35, suprema: 0.5 }
export const SUMMON_ATTACK_MULT: Record<SummonTier, number> = { comum: 0.6, especial: 1, suprema: 1.5 }
export type AbilityDefinition = { version: 1; effects: Effect[]; condicoes?: ConditionId[]; particulas?: boolean; area?: AbilityArea | null; summonName?: string | null }
export type AbilityConfig = { definition?: AbilityDefinition | null; tipo_efeito: string; combat_enabled?: boolean | null }
export function defaultEffect(kind: EffectKind = 'dano'): Effect {
  return {
    kind, scaler: kind === 'cura' || kind === 'invocacao' || kind === 'energia' ? 'intellect' : kind === 'escudo' ? 'resistance' : kind === 'movimento' ? 'agility' : 'attack',
    element: null, appliesElement: false,
    target: ['dano', 'debuff', 'controle'].includes(kind) ? 'enemy' : ['movimento', 'invocacao', 'reacoes'].includes(kind) ? 'self' : 'ally',
    attribute: null, amount: kind === 'reacoes' ? 1 : null, duration: kind === 'invocacao' ? 3 : kind === 'reacoes' ? 2 : null, state: null,
  }
}
export function validateDefinition(value: unknown): string | null {
  if (!value || typeof value !== 'object') return 'Definição ausente.'
  const d = value as AbilityDefinition
  if (d.summonName != null && (typeof d.summonName !== 'string' || d.summonName.length > 40)) return 'Nome da invocação com até 40 letras.'
  if (d.version !== 1 || !Array.isArray(d.effects) || d.effects.length < 1 || d.effects.length > 8) return 'Informe de 1 a 8 efeitos.'
  for (const e of d.effects) {
    if (!e || !Object.hasOwn(EFFECTS, e.kind) || !Object.hasOwn(ATTRIBUTES, e.scaler)) return 'Efeito ou atributo inválido.'
    if (e.element !== null && !ABILITY_ELEMENTS.includes(e.element as typeof ABILITY_ELEMENTS[number])) return 'Elemento inválido.'
    if (typeof e.appliesElement !== 'boolean' || (e.appliesElement && !e.element)) return 'Aplicação elemental exige elemento.'
    // 3.1: energia só em outro aliado (em si mesmo geraria PE do nada).
    const allowed = ['dano', 'debuff', 'controle'].includes(e.kind) ? ['enemy'] : ['movimento', 'invocacao', 'reacoes'].includes(e.kind) ? ['self'] : e.kind === 'energia' ? ['ally'] : ['ally', 'self']
    if (!allowed.includes(e.target)) return 'Alvo incompatível com o efeito.'
    if (e.attribute !== null && !Object.hasOwn(ATTRIBUTES, e.attribute)) return 'Atributo alterado inválido.'
    if (['buff', 'debuff'].includes(e.kind)) {
      if (!e.attribute || !Number.isInteger(e.amount) || e.amount! < 1 || e.amount! > 10) return 'Modificador exige atributo e magnitude de 1 a 10 pontos.'
    } else if (e.kind === 'reacoes') {
      // 4.6: reações a mais por rodada, para quem usa. A duração conta rodadas.
      if (e.attribute !== null || e.element !== null) return 'Reações extras não usam atributo nem elemento.'
      if (!Number.isInteger(e.amount) || e.amount! < 1 || e.amount! > 5) return 'Informe de 1 a 5 reações extras.'
      if (!Number.isInteger(e.duration) || e.duration! < 1 || e.duration! > 5) return 'Informe duração de 1 a 5 rodadas.'
    } else if (e.attribute !== null || e.amount !== null) return 'Modificador incompatível com o efeito.'
    const timed = e.appliesElement || ['buff', 'debuff', 'controle', 'preparacao', 'invocacao', 'reacoes'].includes(e.kind)
    if (timed) {
      if (!Number.isInteger(e.duration) || e.duration! < 1 || e.duration! > 40) return 'Informe duração de 1 a 40 turnos.'
    } else if (e.duration !== null) return 'Este efeito é instantâneo.'
    if (e.kind === 'controle') {
      if (!['medo', 'imobilizacao', 'silencio', 'atordoamento'].includes(e.state ?? '')) return 'Escolha o controle.'
    } else if (e.kind === 'preparacao') {
      if (e.state !== 'marca') return 'Escolha a marca.'
    } else if (e.kind === 'purificacao') {
      if (e.state !== 'remover_penalidade') return 'Escolha a purificação.'
    } else if (e.state !== null) return 'Condição incompatível.'
  }
  if (d.effects[0].kind === 'movimento' && d.effects.some(e => e.target !== 'self')) return 'Movimentação só permite efeitos pessoais.'
  if (d.condicoes !== undefined) {
    if (!Array.isArray(d.condicoes) || d.condicoes.length > 3) return 'Informe no máximo 3 danos contínuos.'
    for (const id of d.condicoes) if (!CONDITION_IDS.includes(id) && !REMOVED_CONDITIONS.includes(id)) return 'Dano contínuo inválido.'
  }
  if (d.area != null && !Object.hasOwn(AREAS, d.area)) return 'Alcance inválido.'
  return null
}
// Efeitos que o motor do servidor resolve. Espelha combat_ability_supported no SQL (patches 25 e 36).
export const COMBAT_SUPPORTED_KINDS: EffectKind[] = ['dano', 'cura', 'escudo', 'buff', 'debuff', 'invocacao', 'controle', 'purificacao', 'energia', 'reacoes']
export function isCombatSupported(definition: AbilityDefinition | null | undefined): boolean {
  if (definition == null) return true
  if (validateDefinition(definition)) return false
  // Fase 4: aplicação elemental deixa marca no destinatário e pode reagir (fase 5).
  return definition.effects.every(e => COMBAT_SUPPORTED_KINDS.includes(e.kind))
}
// Utilizável em combate: legada, ou suportada pelo motor E habilitada pelo mestre.
// Rascunhos antigos não viram utilizáveis sozinhos quando o motor ganha suporte.
export function isAbilityReady(ability: AbilityConfig): boolean {
  if (ability.definition == null) return ['dano', 'cura', 'escudo'].includes(ability.tipo_efeito) && ability.combat_enabled !== false
  return isCombatSupported(ability.definition) && ability.combat_enabled === true
}
export function abilityEffects(ability: AbilityConfig): Pick<Effect, 'kind' | 'target' | 'scaler'>[] {
  if (ability.definition) return ability.definition.effects
  const kind = ability.tipo_efeito as EffectKind
  return [{ kind, target: kind === 'dano' ? 'enemy' : 'ally', scaler: abilityScaler(ability) }]
}
export function abilityScaler(ability: AbilityConfig): Attribute {
  return ability.definition?.effects[0]?.scaler ?? EFEITO_STATUS_ESCALADOR[ability.tipo_efeito as TipoEfeito] ?? 'attack'
}
export function abilitySummary(ability: AbilityConfig): string {
  if (!ability.definition) return 'Escala com ' + ATTRIBUTES[abilityScaler(ability)]
  if (validateDefinition(ability.definition)) return 'Rascunho com definição inválida'
  return ability.definition.effects.map(e => [
    EFFECTS[e.kind], '→ ' + ({ enemy: 'adversário', ally: 'aliado', self: 'usuário' }[e.target]),
    ['dano', 'cura', 'escudo', 'energia'].includes(e.kind) ? 'potência: ' + ATTRIBUTES[e.scaler] : null,
    e.kind === 'escudo' ? 'barreira separada do PV' : null,
    e.kind === 'invocacao' ? (ability.definition?.summonName || 'Invocação') : null,
    e.attribute ? (e.kind === 'debuff' ? '−' : '+') + e.amount + ' ' + ATTRIBUTES[e.attribute] : null,
    e.kind === 'reacoes' ? '+' + e.amount + ' por rodada' : null,
    e.state, e.element, e.appliesElement ? 'aplica marca elemental' : null,
    e.duration ? e.duration + (e.kind === 'invocacao' ? ' turnos do invocador' : e.kind === 'reacoes' ? ' rodadas' : ' turnos') : null,
  ].filter(Boolean).join(' · ')).join(' / ')
}
