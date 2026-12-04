import { describe, expect, it } from 'vitest'
import { describeBonuses, describeQuality, itemBonuses, parseItemDefinition, qualityStep, totalBonuses } from './items'

describe('itens: qualidade', () => {
  it('cada qualidade tem seu degrau de bônus (0/+1/+2/+4)', () => {
    expect(qualityStep('regular')).toBe(0)
    expect(qualityStep('raro')).toBe(1)
    expect(qualityStep('mitico')).toBe(2)
    expect(qualityStep('exotico')).toBe(4)
  })

  it('qualidade desconhecida cai em regular', () => {
    expect(qualityStep('inexistente')).toBe(0)
    expect(describeQuality('inexistente')).toBe('Regular')
    expect(describeQuality('exotico')).toBe('Exótico (+4)')
  })

  it('converte as categorias antigas para as qualidades novas', () => {
    expect(parseItemDefinition(null, 'comum').quality).toBe('regular')
    expect(parseItemDefinition(null, 'epico').quality).toBe('mitico')
    expect(parseItemDefinition(null, 'lendario').quality).toBe('exotico')
  })
})

describe('itens: atributos afetados', () => {
  it('sem atributo marcado o item não tem efeito', () => {
    expect(itemBonuses({ quality: 'exotico', traits: [] })).toEqual({ attack: 0, resistance: 0, agility: 0, intellect: 0, charisma: 0 })
    expect(describeBonuses({ quality: 'exotico', traits: [] })).toBe('')
  })

  it('aplica o degrau da qualidade em cada atributo afetado', () => {
    expect(itemBonuses({ quality: 'mitico', traits: ['attack', 'agility'] })).toMatchObject({ attack: 2, agility: 2, resistance: 0 })
  })

  it('ignora atributo desconhecido e definição ausente', () => {
    expect(itemBonuses({ quality: 'raro', traits: ['attack', 'sorte'] })).toMatchObject({ attack: 1 })
    expect(itemBonuses(null, 'epico')).toEqual({ attack: 0, resistance: 0, agility: 0, intellect: 0, charisma: 0 })
  })

  it('descreve os bônus para exibição', () => {
    expect(describeBonuses({ quality: 'exotico', traits: ['attack'] })).toBe('+4 Ataque')
    expect(describeBonuses({ quality: 'raro', traits: ['attack', 'charisma'] })).toBe('+1 Ataque, +1 Carisma')
  })
})

describe('itens: bônus do equipamento', () => {
  it('soma tudo que está equipado, inclusive a bolsa', () => {
    const total = totalBonuses([
      { items: { definition: { quality: 'raro', traits: ['attack'] }, category: 'raro' } },
      { items: { definition: { quality: 'exotico', traits: ['attack', 'resistance'] }, category: 'exotico' } },
      { items: { definition: null, category: 'lendario' } },
      { items: null },
    ])
    expect(total).toEqual({ attack: 5, resistance: 4, agility: 0, intellect: 0, charisma: 0 })
  })

  it('item antigo sem definição não afeta atributo', () => {
    expect(totalBonuses([{ items: { definition: null, category: 'epico' } }])).toEqual({
      attack: 0,
      resistance: 0,
      agility: 0,
      intellect: 0,
      charisma: 0,
    })
  })
})
