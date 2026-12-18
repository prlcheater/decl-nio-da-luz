import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
import { combatResult } from './combatMetrics'

describe('combatResult', () => {
  const up = { hpCurrent: 10 }, down = { hpCurrent: 0 }
  it('vitória, derrota e encerrado', () => {
    expect(combatResult([up, down], [{ hp: 0 }, { hp: 0 }])).toBe('vitoria')
    expect(combatResult([down, down], [{ hp: 5 }])).toBe('derrota')
    expect(combatResult([up], [{ hp: 0 }, { hp: 5 }])).toBe('encerrado')
    expect(combatResult([], [])).toBe('encerrado')
  })
})
