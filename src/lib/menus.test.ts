import { describe, expect, it } from 'vitest'
import { PADRAO, visivelPara } from './menus'
import { FADE_MUSICA, volumeNoFade } from '@/components/vtt/VttMusic'

describe('menus visíveis', () => {
  it('o padrão é o site até a 5.7: só Destinos escondido', () => {
    expect(Object.entries(PADRAO).filter(([, v]) => !v).map(([k]) => k)).toEqual(['destinos', 'objetivos'])
    // 5.9: Cinemáticas tem chave e começa à mostra; a mesa de combate não tem chave.
    expect(PADRAO.cinematicas).toBe(true)
    expect('vtt' in PADRAO).toBe(false)
  })
  it('submenu some junto com o menu de cima', () => {
    expect(visivelPara({ ...PADRAO }, 'natal')).toBe(true)
    expect(visivelPara({ ...PADRAO, 'mini-jogos': false }, 'natal')).toBe(false)
    expect(visivelPara({ ...PADRAO, natal: false }, 'mini-jogos')).toBe(true)
  })
})

describe('fade da música', () => {
  it('começa em silêncio e chega ao volume escolhido em 4,5 s', () => {
    expect(FADE_MUSICA).toBe(4500)
    expect(volumeNoFade(0.8, 0)).toBe(0)
    expect(volumeNoFade(0.8, 2250)).toBeCloseTo(0.4)
    expect(volumeNoFade(0.8, 4500)).toBe(0.8)
    expect(volumeNoFade(0.8, 9000)).toBe(0.8)
  })
})
