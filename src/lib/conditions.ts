// Catálogo de condições de combate (Beta 1.3). Módulo puro (sem React/Supabase).
// Diferente de `abilityDefinition.STATES` (tipos de controle: medo, imobilização,
// silêncio): aqui ficam os efeitos ao longo do tempo ligados ao turno do alvo.
//
// ATENÇÃO: os números abaixo são PROVISÓRIOS e ainda dependem da calibração do
// Paulo (ver ROADMAP/MEMORIA). Centralizados aqui para o motor e o Codex lerem a
// mesma fonte quando a Beta 1.3 for ligada ao combate.

// Uma condição é o que fica no alvo por alguns turnos: dano contínuo
// (queimadura, veneno, sangramento), modificador de atributo (lentidão,
// corrosão) ou estado que prepara reação (molhado). Os números vivem AQUI —
// fonte única — e são gravados na definição da habilidade/arma quando o mestre
// salva, para o combate resolver no servidor sem duplicar regra.
//
// Escalonamento por fonte: ver SOURCE_DOT_BONUS (qualidade da arma / tier da
// habilidade somam no % do dano contínuo no momento de salvar).

export type ConditionId =
  // padrões (qualquer elemento ou arma)
  | 'lentidao' | 'veneno' | 'sangramento' | 'corrosao' | 'fragilidade' | 'enfraquecimento' | 'regeneracao' | 'foco' | 'atordoamento'
  // Ignis
  | 'queimadura' | 'crepitacao' | 'brasa'
  // Marine
  | 'molhado' | 'afogamento'
  // Glácis
  | 'congelado' | 'hipotermia' | 'geada'
  // Gaia
  | 'germinacao' | 'esporos' | 'enraizado'
  // Élix
  | 'eletrocucao' | 'sobrecarga'
  // Galeo
  | 'desorientacao' | 'vendaval'
  // Granite
  | 'esmagamento' | 'gravidade' | 'petrificacao'
  // Umbra
  | 'drenagem' | 'maldicao' | 'corrosao_sombria'
  // Lexus (restrito)
  | 'julgamento' | 'purificacao'
  // partículas (acúmulos que não fazem dano por turno — viram estouro)
  | 'particula_elix' | 'particula_gaia' | 'particula_galeo' | 'particula_glacis' | 'particula_granite'
  | 'particula_ignis' | 'particula_marine' | 'particula_umbra' | 'particula_lexus'

export type ConditionKind = 'dano_periodico' | 'debuff' | 'buff' | 'estado' | 'particula'
export type ConditionTick = 'inicio_turno' | 'fim_turno' | 'nenhum'
export type ConditionAttribute = 'attack' | 'resistance' | 'agility' | 'intellect' | 'charisma'

export type ConditionEntry = {
  id: ConditionId
  name: string
  /** Como o efeito se manifesta por turno. */
  kind: ConditionKind
  /** Elemento dono; null = padrão (qualquer elemento ou arma). */
  element: string | null
  /** Atributo afetado, quando for buff/debuff de atributo. */
  attribute: ConditionAttribute | null
  /** Dano/cura por turno como fração do PV máximo do alvo (0.05 = 5%; null = nenhum). */
  perTurnPctHp: number | null
  /** Valor fixo por turno (dano) ou modificador do atributo (pontos, com sinal). */
  perTurnAmount: number | null
  /** Quando o efeito "paga" no turno do alvo. */
  tick: ConditionTick
  /** Duração em turnos do alvo (4.9). Partículas contam passadas de vez. */
  turns: number
  /** Quantas cópias somam no máximo (acima disso só estende a duração). */
  maxStacks: number
  /** Se beneficia o portador (aplicável a aliados) ou o prejudica. */
  beneficial: boolean
  /** O dano acumula a cada turno enquanto durar (crepitação, germinação). */
  escalating?: boolean
  /** Fura a barreira: o dano/cura vai direto no PV. */
  ignoresBarrier?: boolean
  /** Devolve metade do dano causado como cura para quem aplicou. */
  leeches?: boolean
  /** Quanto da cura entra no alvo (0 = nada, 0.5 = metade). */
  healMult?: number
  /** Dano recebido amplificado (0.10 = +10%) enquanto durar. */
  incomingDamagePct?: number
  /** Dano causado reduzido (0.10 = −10%) por acúmulo. */
  outgoingDamagePct?: number
  description: string
}

export const CONDITIONS: Record<ConditionId, ConditionEntry> = {
  // ---------- padrões: qualquer elemento ou arma ----------
  lentidao: { id: 'lentidao', name: 'Lentidão', kind: 'debuff', element: null, attribute: 'agility', perTurnPctHp: null, perTurnAmount: -2, tick: 'nenhum', turns: 3, maxStacks: 3, beneficial: false, description: 'Agilidade −2 enquanto durar.' },
  veneno: { id: 'veneno', name: 'Envenenamento', kind: 'dano_periodico', element: null, attribute: null, perTurnPctHp: 0.04, perTurnAmount: null, tick: 'fim_turno', turns: 4, maxStacks: 4, beneficial: false, description: 'Toxina acumulada: sofre dano no fim de cada turno.' },
  sangramento: { id: 'sangramento', name: 'Sangramento', kind: 'dano_periodico', element: null, attribute: null, perTurnPctHp: 0.02, perTurnAmount: 1, tick: 'fim_turno', turns: 3, maxStacks: 5, beneficial: false, description: 'Ferida aberta: dano fixo + fatia do PV por turno, somando acúmulos.' },
  corrosao: { id: 'corrosao', name: 'Corrosão', kind: 'debuff', element: null, attribute: 'resistance', perTurnPctHp: null, perTurnAmount: -2, tick: 'nenhum', turns: 3, maxStacks: 3, beneficial: false, description: 'Reduz Resistência enquanto durar.' },
  fragilidade: { id: 'fragilidade', name: 'Fragilidade', kind: 'debuff', element: null, attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 2, maxStacks: 2, beneficial: false, incomingDamagePct: 0.1, description: 'Recebe +10% de dano por acúmulo enquanto durar.' },
  enfraquecimento: { id: 'enfraquecimento', name: 'Enfraquecimento', kind: 'debuff', element: null, attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 3, maxStacks: 3, beneficial: false, outgoingDamagePct: 0.1, description: 'Causa −10% de dano por acúmulo enquanto durar.' },
  regeneracao: { id: 'regeneracao', name: 'Regeneração', kind: 'buff', element: null, attribute: null, perTurnPctHp: 0.05, perTurnAmount: null, tick: 'inicio_turno', turns: 3, maxStacks: 2, beneficial: true, description: 'Recupera PV a cada turno. Em golpe, vale para quem usou.' },
  foco: { id: 'foco', name: 'Foco', kind: 'buff', element: null, attribute: 'intellect', perTurnPctHp: null, perTurnAmount: 2, tick: 'nenhum', turns: 2, maxStacks: 2, beneficial: true, description: 'Aumenta Intelecto enquanto durar.' },
  atordoamento: { id: 'atordoamento', name: 'Atordoado', kind: 'estado', element: null, attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: false, description: 'Não age nem se move por 1 turno. Dá para tentar se soltar.' },

  // ---------- Ignis (fogo) ----------
  queimadura: { id: 'queimadura', name: 'Queimadura', kind: 'dano_periodico', element: 'Ignis', attribute: null, perTurnPctHp: 0.05, perTurnAmount: null, tick: 'inicio_turno', turns: 3, maxStacks: 3, beneficial: false, description: 'Fogo persistente: sofre dano no início de cada turno.' },
  crepitacao: { id: 'crepitacao', name: 'Crepitação', kind: 'dano_periodico', element: 'Ignis', attribute: null, perTurnPctHp: 0.02, perTurnAmount: null, tick: 'inicio_turno', turns: 3, maxStacks: 1, beneficial: false, escalating: true, description: 'O dano cresce a cada turno (2% → 4% → 6%).' },
  brasa: { id: 'brasa', name: 'Brasa', kind: 'dano_periodico', element: 'Ignis', attribute: null, perTurnPctHp: 0.02, perTurnAmount: null, tick: 'inicio_turno', turns: 2, maxStacks: 1, beneficial: false, healMult: 0, description: 'Dano leve que impede cura enquanto durar.' },

  // ---------- Marine (água) ----------
  molhado: { id: 'molhado', name: 'Molhado', kind: 'estado', element: 'Marine', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 2, maxStacks: 1, beneficial: false, description: 'Estado: prepara Condução (Élix) e Choque térmico (Ignis/Glácis).' },
  afogamento: { id: 'afogamento', name: 'Afogamento', kind: 'dano_periodico', element: 'Marine', attribute: null, perTurnPctHp: 0.03, perTurnAmount: null, tick: 'fim_turno', turns: 2, maxStacks: 1, beneficial: false, description: 'Dano por turno; dobra se o alvo estiver Molhado.' },

  // ---------- Glácis (gelo) ----------
  congelado: { id: 'congelado', name: 'Congelado', kind: 'estado', element: 'Glácis', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: false, description: 'Não age nem se move por 1 turno. Dá para tentar se soltar.' },
  hipotermia: { id: 'hipotermia', name: 'Hipotermia', kind: 'dano_periodico', element: 'Glácis', attribute: 'agility', perTurnPctHp: 0.03, perTurnAmount: -2, tick: 'fim_turno', turns: 3, maxStacks: 2, beneficial: false, description: 'Dano por turno e Agilidade −2 por acúmulo.' },
  geada: { id: 'geada', name: 'Geada', kind: 'debuff', element: 'Glácis', attribute: 'agility', perTurnPctHp: null, perTurnAmount: -1, tick: 'nenhum', turns: 3, maxStacks: 3, beneficial: false, description: 'Agilidade −1 por acúmulo enquanto durar.' },

  // ---------- Gaia (natureza) ----------
  germinacao: { id: 'germinacao', name: 'Germinação', kind: 'dano_periodico', element: 'Gaia', attribute: null, perTurnPctHp: 0.02, perTurnAmount: null, tick: 'fim_turno', turns: 4, maxStacks: 3, beneficial: false, escalating: true, description: 'Raízes crescem: o dano aumenta a cada turno.' },
  esporos: { id: 'esporos', name: 'Esporos', kind: 'dano_periodico', element: 'Gaia', attribute: 'intellect', perTurnPctHp: 0.01, perTurnAmount: -1, tick: 'fim_turno', turns: 3, maxStacks: 2, beneficial: false, description: 'Névoa tóxica: dano leve e Intelecto −1 por acúmulo.' },
  enraizado: { id: 'enraizado', name: 'Enraizado', kind: 'estado', element: 'Gaia', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: false, description: 'Raízes prendem o alvo: ele age, mas não se move.' },

  // ---------- Élix (raio) ----------
  eletrocucao: { id: 'eletrocucao', name: 'Eletrocução', kind: 'dano_periodico', element: 'Élix', attribute: null, perTurnPctHp: 0.03, perTurnAmount: null, tick: 'fim_turno', turns: 2, maxStacks: 3, beneficial: false, description: 'Corrente presa no alvo (dobra se ele estiver Molhado).' },
  sobrecarga: { id: 'sobrecarga', name: 'Sobrecarga', kind: 'estado', element: 'Élix', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 2, maxStacks: 1, beneficial: false, description: 'Estado: habilidades custam +25% de PE enquanto durar.' },

  // ---------- Galeo (vento) ----------
  desorientacao: { id: 'desorientacao', name: 'Desorientação', kind: 'debuff', element: 'Galeo', attribute: 'agility', perTurnPctHp: null, perTurnAmount: -2, tick: 'nenhum', turns: 2, maxStacks: 2, beneficial: false, description: 'Rajada na cara: Agilidade −2 por acúmulo.' },
  vendaval: { id: 'vendaval', name: 'Vendaval', kind: 'debuff', element: 'Galeo', attribute: 'agility', perTurnPctHp: null, perTurnAmount: -2, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: false, description: 'Agilidade −2 por 1 turno.' },

  // ---------- Granite (terra) ----------
  esmagamento: { id: 'esmagamento', name: 'Esmagamento', kind: 'dano_periodico', element: 'Granite', attribute: 'resistance', perTurnPctHp: 0.02, perTurnAmount: -2, tick: 'fim_turno', turns: 3, maxStacks: 3, beneficial: false, description: 'Peso sobre o alvo: dano por turno e Resistência −2 por acúmulo.' },
  gravidade: { id: 'gravidade', name: 'Gravidade', kind: 'debuff', element: 'Granite', attribute: 'agility', perTurnPctHp: null, perTurnAmount: -4, tick: 'nenhum', turns: 2, maxStacks: 1, beneficial: false, description: 'Agilidade −4 enquanto durar.' },
  petrificacao: { id: 'petrificacao', name: 'Petrificação', kind: 'estado', element: 'Granite', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: false, description: 'Não age nem se move por 1 turno. Dá para tentar se soltar.' },

  // ---------- Umbra (escuridão) ----------
  drenagem: { id: 'drenagem', name: 'Drenagem', kind: 'dano_periodico', element: 'Umbra', attribute: null, perTurnPctHp: 0.03, perTurnAmount: null, tick: 'fim_turno', turns: 2, maxStacks: 2, beneficial: false, leeches: true, description: 'Suga PV: o autor recupera metade do dano causado.' },
  maldicao: { id: 'maldicao', name: 'Maldição', kind: 'dano_periodico', element: 'Umbra', attribute: null, perTurnPctHp: 0.02, perTurnAmount: null, tick: 'fim_turno', turns: 3, maxStacks: 2, beneficial: false, healMult: 0.5, description: 'Dano por turno e cura recebida pela metade.' },
  corrosao_sombria: { id: 'corrosao_sombria', name: 'Corrosão sombria', kind: 'debuff', element: 'Umbra', attribute: 'resistance', perTurnPctHp: null, perTurnAmount: -3, tick: 'nenhum', turns: 3, maxStacks: 2, beneficial: false, description: 'Resistência −3 por acúmulo enquanto durar.' },

  // ---------- Lexus (restrito) ----------
  julgamento: { id: 'julgamento', name: 'Julgamento', kind: 'dano_periodico', element: 'Lexus', attribute: null, perTurnPctHp: 0.04, perTurnAmount: null, tick: 'fim_turno', turns: 2, maxStacks: 1, beneficial: false, ignoresBarrier: true, description: 'Dano que fura a barreira: vai direto no PV.' },
  purificacao: { id: 'purificacao', name: 'Purificação', kind: 'estado', element: 'Lexus', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 1, maxStacks: 1, beneficial: true, description: 'Remove os enfraquecimentos e as condições negativas do aliado.' },

  // ---------- partículas (acúmulos): sem dano por turno, validade 3 turnos ----------
  // Sem teto de acúmulos (maxStacks alto). Quem aplica é arma (com elemento) ou
  // habilidade; o estouro é uma opção do leque de ações no VTT.
  particula_elix: { id: 'particula_elix', name: 'Partículas de Élix', kind: 'particula', element: 'Élix', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Acúmulos elétricos que podem ser executados num golpe.' },
  particula_gaia: { id: 'particula_gaia', name: 'Partículas de Gaia', kind: 'particula', element: 'Gaia', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Acúmulos naturais que podem ser executados num golpe.' },
  particula_galeo: { id: 'particula_galeo', name: 'Partículas de Galeo', kind: 'particula', element: 'Galeo', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Acúmulos de vento que podem ser executados num golpe.' },
  particula_glacis: { id: 'particula_glacis', name: 'Partículas de Glácis', kind: 'particula', element: 'Glácis', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Cristais acumulados que podem ser executados num golpe.' },
  particula_granite: { id: 'particula_granite', name: 'Partículas de Granite', kind: 'particula', element: 'Granite', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Fragmentos de terra que podem ser executados num golpe.' },
  particula_ignis: { id: 'particula_ignis', name: 'Partículas de Ignis', kind: 'particula', element: 'Ignis', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Fuligem acumulada que pode ser executada num golpe.' },
  particula_marine: { id: 'particula_marine', name: 'Partículas de Marine', kind: 'particula', element: 'Marine', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Gotas acumuladas que podem ser executadas num golpe.' },
  particula_umbra: { id: 'particula_umbra', name: 'Partículas de Umbra', kind: 'particula', element: 'Umbra', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Camadas de sombra que podem ser executadas num golpe.' },
  particula_lexus: { id: 'particula_lexus', name: 'Partículas de Lexus', kind: 'particula', element: 'Lexus', attribute: null, perTurnPctHp: null, perTurnAmount: null, tick: 'nenhum', turns: 6, maxStacks: 99, beneficial: false, description: 'Luz concentrada que pode ser executada num golpe.' },
}

export const CONDITION_IDS = Object.keys(CONDITIONS) as ConditionId[]
/** Saíram do jogo. Definições antigas ainda podem citá-las: são ignoradas, sem invalidar a habilidade. */
export const REMOVED_CONDITIONS = ['espasmo']
/** Só as condições que existem hoje (descarta as removidas de uma definição salva). */
export const knownConditions = (ids: readonly string[] | null | undefined) => (ids ?? []).filter((id): id is ConditionId => Object.hasOwn(CONDITIONS, id))

/** Dano/cura efetivos de uma condição num turno, dado o PV máximo do alvo. */
export function conditionTickValue(condition: ConditionEntry, hpMax: number): number {
  const pct = condition.perTurnPctHp ? Math.round(condition.perTurnPctHp * hpMax) : 0
  const flat = condition.perTurnAmount ? Math.abs(condition.perTurnAmount) : 0
  return pct + flat
}

// ---------- escalonamento por fonte ----------
// Quanto a fonte soma no % do dano contínuo: arma mais rara e habilidade mais
// alta queimam/envenenam mais forte (regra definida com o Paulo em 04/12/2026).
export const ITEM_QUALITY_DOT_BONUS: Record<'regular' | 'raro' | 'mitico' | 'exotico', number> = {
  regular: 0,
  raro: 0.01,
  mitico: 0.02,
  exotico: 0.04,
}
export const ABILITY_TIER_DOT_BONUS: Record<'comum' | 'especial' | 'suprema', number> = {
  comum: 0,
  especial: 0.01,
  suprema: 0.02,
}

export function dotBonusForQuality(quality: string | null | undefined): number {
  const key = (quality ?? 'regular') as keyof typeof ITEM_QUALITY_DOT_BONUS
  return ITEM_QUALITY_DOT_BONUS[key] ?? 0
}

export function dotBonusForTier(tier: string | null | undefined): number {
  const key = (tier ?? 'comum') as keyof typeof ABILITY_TIER_DOT_BONUS
  return ABILITY_TIER_DOT_BONUS[key] ?? 0
}

/** % do PV máximo por turno, já com o bônus da fonte e os acúmulos. */
export function conditionDamagePct(condition: ConditionEntry, sourceBonus = 0, stacks = 1): number {
  if (condition.kind !== 'dano_periodico' || condition.perTurnPctHp == null) return 0
  return (condition.perTurnPctHp + sourceBonus) * stacks
}

/** Dano do turno: fatia do PV (×2, ×3, ×4 a cada turno se `escalating`) + valor fixo, por acúmulo. */
export function conditionTickDamage(condition: ConditionEntry, hpMax: number, sourceBonus = 0, stacks = 1, elapsedTurns = 0): number {
  if (condition.kind !== 'dano_periodico') return 0
  const escalation = condition.escalating ? 1 + Math.min(elapsedTurns, 3) : 1
  const raw = conditionDamagePct(condition, sourceBonus, stacks) * hpMax * escalation
  const flat = (condition.perTurnAmount ?? 0) * stacks
  return Math.max(0, Math.round(raw) + flat)
}

/** Cura do turno de uma condição benéfica (regeneração). */
export function conditionTickHeal(condition: ConditionEntry, hpMax: number, stacks = 1): number {
  if (condition.kind !== 'buff' || condition.perTurnPctHp == null) return 0
  return Math.max(0, Math.round(condition.perTurnPctHp * stacks * hpMax))
}

// Listas pré-agrupadas uma vez no carregamento do módulo: os formulários pedem
// por elemento/tick a cada render, então nada de varrer o catálogo toda vez.
// As partículas ficam FORA destas listas — elas têm espaço próprio no formulário
// (um simples "aplica / não aplica" + o estouro no leque de ações do VTT).
const ALL_CONDITIONS: ConditionEntry[] = CONDITION_IDS.map((id) => CONDITIONS[id])
const CONDITION_ENTRIES: ConditionEntry[] = ALL_CONDITIONS.filter((c) => c.kind !== 'particula')
const PARTICLES: ConditionEntry[] = ALL_CONDITIONS.filter((c) => c.kind === 'particula')
const STANDARD_CONDITIONS: ConditionEntry[] = CONDITION_ENTRIES.filter((c) => c.element === null)
const BY_ELEMENT = new Map<string, ConditionEntry[]>()
const BY_TICK = new Map<ConditionTick, ConditionEntry[]>()
for (const entry of CONDITION_ENTRIES) {
  if (entry.element !== null) {
    const list = BY_ELEMENT.get(entry.element) ?? []
    list.push(entry)
    BY_ELEMENT.set(entry.element, list)
  }
  const tickList = BY_TICK.get(entry.tick) ?? []
  tickList.push(entry)
  BY_TICK.set(entry.tick, tickList)
}

// ---------- partículas: aplicação e estouro ----------
// Quantas partículas a fonte aplica por acerto (valor fixo por fonte; nada de
// campo no formulário). Habilidade usa comum/especial/suprema; arma usa a
// qualidade; o banco chama o tier de base/sintetica.
const PARTICLE_STEP: Record<string, number> = {
  comum: 1, base: 1, regular: 1,
  especial: 2, sintetica: 2, raro: 2,
  suprema: 3, mitico: 3,
  exotico: 4,
}
export function particleStep(source: string | null | undefined): number {
  return PARTICLE_STEP[(source ?? 'comum')] ?? 1
}

// Estouro: quanto cada partícula vale, pelo tier da habilidade usada.
const BURST_BY_TIER = {
  comum: { pct: 0.015, flat: 10 },
  especial: { pct: 0.02, flat: 15 },
  suprema: { pct: 0.03, flat: 20 },
}
function normalizeTier(tier: string | null | undefined): keyof typeof BURST_BY_TIER {
  if (tier === 'suprema') return 'suprema'
  if (tier === 'especial' || tier === 'sintetica') return 'especial'
  return 'comum'
}
export function burstPerParticle(tier: string | null | undefined): { pct: number; flat: number } {
  return BURST_BY_TIER[normalizeTier(tier)]
}

/** Dano extra de estourar `particles` partículas num alvo com `hpMax` de PV. */
export function burstDamage(tier: string | null | undefined, particles: number, hpMax: number): number {
  if (particles <= 0) return 0
  const { pct, flat } = burstPerParticle(tier)
  return Math.round(particles * (pct * hpMax + flat))
}

/** A partícula do elemento (uma por elemento no catálogo). */
export function particleForElement(element: string | null | undefined): ConditionEntry | null {
  if (!element) return null
  return PARTICLES.find((c) => c.element === element) ?? null
}

/** Todas as partículas, para listagens (ex.: Codex). */
export function allParticles(): ConditionEntry[] {
  return PARTICLES
}

/** Padrões (sem elemento): valem para qualquer elemento ou arma. Lista estável. */
export function standardConditions(): ConditionEntry[] {
  return STANDARD_CONDITIONS
}

/** Condições do elemento pedido — busca O(1) na lista pré-agrupada. */
export function conditionsForElement(element: string | null | undefined): ConditionEntry[] {
  if (!element) return []
  return BY_ELEMENT.get(element) ?? []
}

/** Condições que pagam num momento do turno do alvo. */
export function conditionsByTick(tick: ConditionTick): ConditionEntry[] {
  return BY_TICK.get(tick) ?? []
}
