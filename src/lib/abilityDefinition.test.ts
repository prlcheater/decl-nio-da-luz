import { describe, expect, it } from 'vitest'
import { ATTRIBUTES, abilityScaler, abilitySummary, defaultEffect, isAbilityReady, isCombatSupported, summonCount, validateDefinition, type Attribute, type Effect, type EffectKind } from './abilityDefinition'
import { calculateDamage } from './diceEngine'

const definition = (effects: Effect[]) => ({ version: 1 as const, effects })
const damage: Effect = { ...defaultEffect(), scaler: 'agility' }
const debuff: Effect = { ...defaultEffect('debuff'), attribute: 'charisma', amount: 2, duration: 2 }
const hybrid = definition([damage, debuff])

describe('abilityDefinition', () => {
  it('mapeia as habilidades legadas e aceita os 5 escaladores', () => {
    for (const [kind, scaler] of [['dano', 'attack'], ['cura', 'intellect'], ['escudo', 'resistance']] as const) {
      expect(abilityScaler({ tipo_efeito: kind })).toBe(scaler)
      expect(isAbilityReady({ tipo_efeito: kind })).toBe(true)
      for (const key of Object.keys(ATTRIBUTES) as Attribute[]) {
        const d = definition([{ ...defaultEffect(kind), scaler: key }])
        expect(validateDefinition(d)).toBeNull()
        expect(isAbilityReady({ tipo_efeito: kind, definition: d, combat_enabled: true })).toBe(true)
        expect(isAbilityReady({ tipo_efeito: kind, definition: d })).toBe(false) // sem habilitação explícita
        expect(abilityScaler({ tipo_efeito: kind, definition: d })).toBe(key)
      }
    }
  })

  it('escala os dados pelo atributo', () => {
    expect(calculateDamage({ tier: 'especial', nivelHabilidade: 1, statusEscalador: 4 }).nDados).toBe(40)
    expect(calculateDamage({ tier: 'especial', nivelHabilidade: 1, statusEscalador: 6 }).nDados).toBe(60)
  })

  it('dano + debuff é suportado, mas rascunho só vale depois de habilitado', () => {
    expect(validateDefinition(hybrid)).toBeNull()
    expect(isCombatSupported(hybrid)).toBe(true)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: hybrid })).toBe(false)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: hybrid, combat_enabled: true })).toBe(true)
    expect(abilitySummary({ tipo_efeito: 'dano', definition: hybrid })).toMatch(/Carisma/)
    expect(isAbilityReady({ tipo_efeito: 'dano', combat_enabled: false })).toBe(false)
  })

  it('escudo em si mesmo é barreira suportada', () => {
    const selfShield = definition([{ ...defaultEffect('escudo'), target: 'self' }])
    expect(isCombatSupported(selfShield)).toBe(true)
    expect(abilitySummary({ tipo_efeito: 'escudo', definition: selfShield })).toMatch(/barreira/)
  })

  it('preparação e movimento são válidos mas ainda não entram no combate', () => {
    const states: Partial<Record<EffectKind, Effect['state']>> = { preparacao: 'marca', movimento: null }
    for (const [k, state] of Object.entries(states) as [EffectKind, Effect['state']][]) {
      const e: Effect = { ...defaultEffect(k), state, duration: ['controle', 'preparacao'].includes(k) ? 1 : null }
      expect(validateDefinition(definition([e])), k).toBeNull()
      expect(isCombatSupported(definition([e])), k).toBe(false)
      expect(isAbilityReady({ tipo_efeito: 'dano', definition: definition([e]), combat_enabled: true }), k).toBe(false)
    }
  })

  it('recusa definições inválidas', () => {
    const bad = [
      definition([{ ...damage, target: 'ally' }]),
      definition([{ ...defaultEffect('cura'), target: 'enemy' }]),
      definition([{ ...debuff, amount: -1 }]),
      definition([{ ...debuff, amount: 1.5 }]),
      definition([{ ...debuff, duration: 0 }]),
      definition([{ ...debuff, attribute: null }]),
      definition([{ ...damage, appliesElement: true }]),
      definition([{ ...damage, element: 'inventado' }]),
      definition([{ ...damage, attribute: 'attack' }]),
      definition([defaultEffect('movimento'), debuff]),
      { version: 2, effects: [damage] },
      definition([]),
      definition(Array(9).fill(damage)),
    ]
    for (const d of bad) expect(validateDefinition(d)).not.toBeNull()
  })

  it('aplicação elemental é suportada e continua exigindo habilitação', () => {
    const elemental = definition([{ ...damage, element: 'Marine', appliesElement: true, duration: 2 }])
    expect(validateDefinition(elemental)).toBeNull()
    expect(isCombatSupported(elemental)).toBe(true)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: elemental })).toBe(false)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: elemental, combat_enabled: true })).toBe(true)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: definition([{ ...damage, element: 'Marine' }]), combat_enabled: true })).toBe(true)
    expect(isAbilityReady({ tipo_efeito: 'dano', definition: { version: 99, effects: [] } as never })).toBe(false)
  })
})

describe('reações extras (4.6)', () => {
  const extra = { ...defaultEffect('reacoes'), amount: 3 }
  it('entra como efeito adicional do dano e funciona em combate', () => {
    expect(extra).toMatchObject({ target: 'self', duration: 2 })
    const d = definition([defaultEffect('dano'), extra])
    expect(validateDefinition(d)).toBeNull()
    expect(isCombatSupported(d)).toBe(true)
    expect(abilitySummary({ tipo_efeito: 'dano', definition: d })).toContain('+3 por rodada · 2 rodadas')
  })
  it('recusa quantidade, duração, alvo e elemento inválidos', () => {
    for (const bad of [{ amount: 6 }, { amount: null }, { duration: 6 }, { duration: null }, { target: 'ally' as const }, { element: 'Ignis' }])
      expect(validateDefinition(definition([{ ...extra, ...bad }]))).not.toBeNull()
  })
})

describe('invocação (2.8)', () => {
  const summon = defaultEffect('invocacao')
  it('nasce pessoal, com quantidade e duração', () => {
    expect(summon).toMatchObject({ target: 'self', amount: null, duration: 3, attribute: null })
    expect(validateDefinition(definition([summon]))).toBeNull()
    expect(isCombatSupported(definition([summon]))).toBe(true)
  })
  it('recusa quantidade manual, alvo alheio, sem duração e nome longo', () => {
    expect(validateDefinition(definition([{ ...summon, amount: 2 }]))).toMatch(/Modificador/)
    expect(validateDefinition(definition([{ ...summon, target: 'ally' }]))).toMatch(/Alvo/)
    expect(validateDefinition(definition([{ ...summon, duration: null }]))).toMatch(/duração/)
    expect(validateDefinition({ ...definition([summon]), summonName: 'x'.repeat(41) })).toMatch(/40/)
  })
  it('quantidade por qualidade + nível (igual ao servidor)', () => {
    const pairs: [string, number][] = [['comum', 1], ['comum', 6], ['comum', 10], ['especial', 1], ['especial', 5], ['especial', 10], ['suprema', 1], ['suprema', 4], ['suprema', 10]]
    expect(pairs.map(([t, l]) => summonCount(t, l))).toEqual([2, 3, 4, 2, 3, 5, 2, 3, 6])
  })
  it('resume com nome e turnos do invocador', () => {
    const text = abilitySummary({ tipo_efeito: 'dano', definition: { ...definition([summon]), summonName: 'Drone' } })
    expect(text).toContain('Drone')
    expect(text).toContain('turnos do invocador')
  })
})
