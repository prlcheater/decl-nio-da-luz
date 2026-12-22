import { describe, expect, it } from 'vitest'
import { FRAQUEZA_SUGERIDA, SHIELD_ELEMENTS, clampShield, shieldConfig, shieldHit, type ShieldTipo } from './shield'

describe('escudo do inimigo', () => {
  it('toda troca de tipo dá uma ficha coerente', () => {
    const tipos: ShieldTipo[] = ['nenhum', 'elemental', 'fisico']
    for (const a of tipos) for (const b of tipos) for (const el of [...SHIELD_ELEMENTS, null, 'Fogo']) {
      const prev = shieldConfig(a, 1200, { shield_elemento: el, shield_fraqueza: el, shield_max: 400 })
      const c = shieldConfig(b, 1200, prev)
      if (c.shield_tipo === 'nenhum') expect(c).toEqual({ shield_tipo: 'nenhum', shield_elemento: null, shield_fraqueza: null, shield_max: 0 })
      else expect(c.shield_max).toBeGreaterThan(0)
      if (c.shield_tipo === 'fisico') expect([c.shield_elemento, c.shield_fraqueza]).toEqual([null, null])
      if (c.shield_tipo === 'elemental') {
        expect(SHIELD_ELEMENTS).toContain(c.shield_elemento)
        expect(SHIELD_ELEMENTS).toContain(c.shield_fraqueza)
        expect(c.shield_elemento).not.toBe(c.shield_fraqueza)
      }
    }
  })

  it('sugestão de fraqueza nunca é o próprio elemento', () => {
    for (const el of SHIELD_ELEMENTS) expect(FRAQUEZA_SUGERIDA[el]).toBeTruthy()
    for (const el of SHIELD_ELEMENTS) expect(FRAQUEZA_SUGERIDA[el]).not.toBe(el)
  })

  it('valor entre 1 e 3x a vida', () => {
    expect(clampShield(0, 1000)).toBe(1)
    expect(clampShield(-50, 1000)).toBe(1)
    expect(clampShield(99999, 1000)).toBe(3000)
    expect(clampShield(Number.NaN, 1000)).toBe(1)
    expect(shieldConfig('fisico', 1000).shield_max).toBe(300)
  })

  it('fraqueza, mesmo elemento, básico e energia', () => {
    const fogo = shieldConfig('elemental', 1000, { shield_elemento: 'Ignis', shield_fraqueza: 'Marine', shield_max: 500 })
    expect(shieldHit(fogo, 500, 100, 'Marine')).toMatchObject({ shield: 300, hpLoss: 0 })
    expect(shieldHit(fogo, 500, 100, 'Ignis')).toMatchObject({ shield: 500, hpLoss: 0, immune: true })
    expect(shieldHit(fogo, 500, 100, null)).toMatchObject({ shield: 400, hpLoss: 0 })
    expect(shieldHit(fogo, 500, 100, 'Galeo')).toMatchObject({ shield: 400, hpLoss: 0 })
    // Quebra: o resto do golpe volta à escala normal e vai para a vida.
    expect(shieldHit(fogo, 100, 100, 'Marine')).toMatchObject({ shield: 0, hpLoss: 50, broke: true })
    const energia = shieldConfig('fisico', 1000, { shield_max: 500 })
    expect(shieldHit(energia, 500, 100, 'Ignis')).toMatchObject({ shield: 425 })
    expect(shieldHit(energia, 500, 100, null)).toMatchObject({ shield: 425 })
    expect(shieldHit(energia, 0, 100, null)).toMatchObject({ shield: 0, hpLoss: 100 })
  })
})
