import { describe, it, expect } from 'vitest'
import { ABILITY_ELEMENTS } from './abilityDefinition'
import {
  CONDITIONS,
  CONDITION_IDS,
  allParticles,
  burstDamage,
  burstPerParticle,
  conditionDamagePct,
  conditionTickDamage,
  conditionTickHeal,
  conditionTickValue,
  conditionsByTick,
  conditionsForElement,
  dotBonusForQuality,
  dotBonusForTier,
  knownConditions,
  particleForElement,
  particleStep,
  standardConditions,
} from './conditions'

describe('catálogo de condições', () => {
  it('cada id do índice aponta para a entrada correspondente', () => {
    expect(CONDITION_IDS.length).toBeGreaterThan(0)
    for (const id of CONDITION_IDS) {
      expect(CONDITIONS[id].id).toBe(id)
      expect(CONDITIONS[id].name.length).toBeGreaterThan(0)
    }
  })

  it('dano periódico usa fração do PV máximo do alvo', () => {
    expect(conditionTickValue(CONDITIONS.queimadura, 1000)).toBe(50)
    expect(conditionTickValue(CONDITIONS.veneno, 1000)).toBe(40)
  })

  it('buff/debuff de atributo conta o modificador fixo (em módulo)', () => {
    expect(conditionTickValue(CONDITIONS.corrosao, 1000)).toBe(2)
    expect(conditionTickValue(CONDITIONS.foco, 1000)).toBe(2)
  })

  it('agrupa por momento do turno do alvo', () => {
    const inicio = conditionsByTick('inicio_turno').map((c) => c.id)
    expect(inicio).toContain('queimadura')
    expect(inicio).toContain('regeneracao')
    expect(conditionsByTick('fim_turno').map((c) => c.id)).toContain('veneno')
  })

  it('condição removida sai de uma definição salva', () => {
    expect(knownConditions(['espasmo', 'veneno'])).toEqual(['veneno'])
    expect(knownConditions(undefined)).toEqual([])
  })

  it('marca o que beneficia o portador', () => {
    expect(CONDITIONS.foco.beneficial).toBe(true)
    expect(CONDITIONS.queimadura.beneficial).toBe(false)
  })
})

describe('condições: listas por elemento', () => {
  it('padrões valem para qualquer elemento ou arma (element = null)', () => {
    const standard = standardConditions().map((c) => c.id)
    expect(standard.length).toBe(9)
    expect(standard).toContain('veneno')
    expect(standard).toContain('sangramento')
    expect(standard).toContain('lentidao')
  })

  it('cada elemento tem a sua lista fechada', () => {
    expect(conditionsForElement('Ignis').map((c) => c.id)).toEqual(['queimadura', 'crepitacao', 'brasa'])
    expect(conditionsForElement('Glácis').map((c) => c.id)).toEqual(['congelado', 'hipotermia', 'geada'])
    expect(conditionsForElement('Marine').map((c) => c.id)).toEqual(['molhado', 'afogamento'])
    expect(conditionsForElement(null)).toEqual([])
  })

  it('toda condição de elemento aponta para um elemento que existe', () => {
    for (const id of CONDITION_IDS) {
      const element = CONDITIONS[id].element
      if (element !== null) expect(ABILITY_ELEMENTS).toContain(element)
    }
  })
})

describe('condições: dano contínuo e escalonamento da fonte', () => {
  it('qualidade da arma e tier da habilidade somam no % do dano', () => {
    expect(dotBonusForQuality('regular')).toBe(0)
    expect(dotBonusForQuality('raro')).toBe(0.01)
    expect(dotBonusForQuality('exotico')).toBe(0.04)
    expect(dotBonusForTier('comum')).toBe(0)
    expect(dotBonusForTier('suprema')).toBe(0.02)
  })

  it('queimadura (5%) em arma exótica (+4%) tira 9% do PV por turno', () => {
    expect(conditionTickDamage(CONDITIONS.queimadura, 1000, dotBonusForQuality('exotico'))).toBe(90)
    expect(conditionDamagePct(CONDITIONS.queimadura, 0.04)).toBeCloseTo(0.09, 5)
  })

  it('acúmulos multiplicam e condição escalonada cresce a cada turno', () => {
    expect(conditionTickDamage(CONDITIONS.veneno, 1000, 0, 2)).toBe(80)
    expect(conditionTickDamage(CONDITIONS.crepitacao, 1000, 0, 1, 2)).toBe(60)
  })

  it('sangramento soma o valor fixo; regeneração cura pelo % do PV', () => {
    expect(conditionTickDamage(CONDITIONS.sangramento, 1000)).toBe(21)
    expect(conditionTickHeal(CONDITIONS.regeneracao, 1000)).toBe(50)
  })

  it('condição que não é dano periódico não tira PV', () => {
    expect(conditionTickDamage(CONDITIONS.lentidao, 1000)).toBe(0)
    expect(conditionTickDamage(CONDITIONS.molhado, 1000)).toBe(0)
  })
})

describe('partículas: aplicação e estouro', () => {
  it('a quantidade aplicada sobe com a fonte (tier da habilidade / qualidade da arma)', () => {
    expect(particleStep('comum')).toBe(1)
    expect(particleStep('base')).toBe(1)
    expect(particleStep('regular')).toBe(1)
    expect(particleStep('especial')).toBe(2)
    expect(particleStep('sintetica')).toBe(2)
    expect(particleStep('suprema')).toBe(3)
    expect(particleStep('mitico')).toBe(3)
    expect(particleStep('exotico')).toBe(4)
    expect(particleStep(null)).toBe(1)
  })

  it('cada elemento tem uma partícula, e ela não tira PV por turno', () => {
    expect(allParticles().length).toBe(9)
    for (const p of allParticles()) {
      expect(p.element).not.toBeNull()
      expect(p.perTurnPctHp).toBeNull()
      expect(conditionTickDamage(p, 1000)).toBe(0)
    }
    expect(particleForElement('Lexus')?.id).toBe('particula_lexus')
    expect(particleForElement(null)).toBeNull()
  })

  it('partículas não aparecem nas listas de efeitos no tempo', () => {
    const ids = [...standardConditions(), ...conditionsForElement('Ignis')].map((c) => c.id)
    expect(ids.some((id) => id.startsWith('particula_'))).toBe(false)
  })

  it('o estouro vale por partícula, conforme o tier da habilidade usada', () => {
    expect(burstPerParticle('comum')).toEqual({ pct: 0.015, flat: 10 })
    expect(burstPerParticle('sintetica')).toEqual({ pct: 0.02, flat: 15 })
    expect(burstPerParticle('suprema')).toEqual({ pct: 0.03, flat: 20 })
    expect(burstDamage('comum', 5, 1000)).toBe(125)
    expect(burstDamage('suprema', 8, 1000)).toBe(400)
    expect(burstDamage('suprema', 0, 1000)).toBe(0)
  })
})
