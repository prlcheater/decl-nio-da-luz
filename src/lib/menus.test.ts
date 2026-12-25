import { describe, expect, it } from 'vitest'
import { ORDEM_PADRAO, PADRAO, ordemDe, ordenar, trocar, visivelPara } from './menus'
import { FADE_MUSICA, volumeNoFade } from '@/components/vtt/VttMusic'

describe('menus visíveis', () => {
  it('o padrão é o site até a 5.7: só Destinos escondido', () => {
    expect(Object.entries(PADRAO).filter(([, v]) => !v).map(([k]) => k)).toEqual(['destinos', 'objetivos', 'destinos3'])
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

describe('ordem dos menus', () => {
  it('sem ordem gravada, fica a padrão; com ordem, segue o mestre', () => {
    expect(ordemDe({})).toEqual(ORDEM_PADRAO)
    const nova = trocar(ORDEM_PADRAO, 'ficha', 'destinos')
    expect(nova.slice(0, 2)).toEqual(['destinos', 'ficha'])
    expect(ordemDe(Object.fromEntries(nova.map((c, i) => [c, i + 1])))).toEqual(nova)
  })
  it('chave sem número vai para o fim, sem sumir nem repetir', () => {
    const o = ordemDe({ lores: 1, ficha: 2 })
    expect(o.slice(0, 2)).toEqual(['lores', 'ficha'])
    expect([...o].sort()).toEqual([...ORDEM_PADRAO].sort())
  })
  it('a numeração segue a posição e os jogadores veem a mesma ordem', () => {
    const itens = [{ chave: 'ficha' as const, n: 'F' }, { chave: 'lores' as const, n: 'L' }, { n: 'sem chave' }, { chave: 'mini-jogos' as const, n: 'M' }]
    const ordem = trocar(trocar(ORDEM_PADRAO, 'ficha', 'mini-jogos'), 'lores', 'ficha')
    expect(ordenar(itens, ordem).map((i) => i.n)).toEqual(['M', 'F', 'L', 'sem chave'])
    expect(ordenar(itens, ordem).at(-1)?.n).toBe('sem chave')
    expect(trocar(ORDEM_PADRAO, 'ficha', 'ficha')).toEqual(ORDEM_PADRAO)
  })
})
