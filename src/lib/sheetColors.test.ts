import { describe, expect, it } from 'vitest'
import { ownColors, sheetColors } from './sheetColors'

describe('cor da ficha', () => {
  it('usa a cor própria, o elemento ou a reserva', () => {
    const base: [string, string] = ['#111111', '#222222']
    expect(sheetColors('Veigas Di Cadmus', 'Élix', base)).toEqual(ownColors('VEIGAS'))
    expect(sheetColors('Vladlena', 'Ignis', base)).toEqual(['#E34234', '#FF3B30'])
    expect(sheetColors('Sem Elemento', null, base)).toEqual(base)
    expect(ownColors('constructor')).toBeNull()
    expect(ownColors(null)).toBeNull()
  })
})
