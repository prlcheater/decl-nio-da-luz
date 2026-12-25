import { describe, expect, it, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: {} }))
import { fatosDaHabilidade, garantirFatos } from './habilidadeIA'
import { defaultEffect } from './abilityDefinition'

describe('habilidade com IA', () => {
  it('monta os trechos em negrito a partir dos efeitos', () => {
    const buff = { ...defaultEffect('buff'), attribute: 'attack' as const, amount: 2, duration: 3 }
    expect(fatosDaHabilidade({ version: 1, effects: [defaultEffect('dano'), buff] })).toEqual(['**+2 de Ataque**', '**3 turnos**'])
  })
  it('acrescenta no fim o que a IA esqueceu', () => {
    expect(garantirFatos('Golpe forte por **3 turnos**.', ['**3 turnos**', '**+2 de Ataque**'])).toBe('Golpe forte por **3 turnos**.\n\nEfeitos: **+2 de Ataque**.')
    expect(garantirFatos('Tudo certo com **1 turno**.', ['**1 turno**'])).toBe('Tudo certo com **1 turno**.')
  })
})
