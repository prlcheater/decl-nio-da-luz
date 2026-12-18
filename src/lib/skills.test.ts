import { describe, expect, it } from 'vitest'
import { describeSkillBuffs, parseSkillBonuses, parseSkillBuffs, skillTierLabel, withSkillBonuses } from './skills'

describe('perícias', () => {
  it('sem definição é narrativa', () => {
    expect(parseSkillBuffs(null)).toEqual({})
    expect(parseSkillBuffs({})).toEqual({})
    expect(describeSkillBuffs({})).toBe('')
  })

  it('lê os buffs, limita a +3 e ignora o que não reconhece', () => {
    expect(parseSkillBuffs({ buffs: { attack: 2, agility: 99, charisma: 0, intellect: '3', sorte: 4 } })).toEqual({ attack: 2, agility: 3 })
    expect(describeSkillBuffs({ attack: 2, agility: 1 })).toBe('+2 Ataque, +1 Agilidade')
  })

  it('o valor diz o tipo da perícia', () => {
    expect([{}, { attack: 1 }, { agility: 2 }, { charisma: 3 }].map(skillTierLabel)).toEqual(['Narrativa', 'Comum', 'Especial', 'Suprema'])
  })

  it('soma nos atributos sem alterar a ficha original', () => {
    const base = { attack: 4, resistance: 2, agility: 0, intellect: 1, charisma: 0, skill_bonuses: { attack: 3 } }
    expect(withSkillBonuses(base)).toMatchObject({ attack: 7, resistance: 2 })
    expect(base.attack).toBe(4)
    expect(parseSkillBonuses(undefined)).toMatchObject({ attack: 0, charisma: 0 })
  })
})
