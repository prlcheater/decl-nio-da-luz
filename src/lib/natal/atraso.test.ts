import { expect, it } from 'vitest'
import { ESCONDERIJOS } from './mapa'
import { Partida, TEMPOS, type Jogador } from './motor'

const pessoas: Jogador[] = [{ id: 'g', nome: 'G', foto: null, papel: 'grinch' }, { id: 'a', nome: 'A', foto: null, papel: 'ajudante' }]

// O jogador vê a partida com atraso dos dois lados e toca no botão assim que ele aparece,
// ainda andando. O mestre tem que aceitar em qualquer canto do mapa.
it.each(ESCONDERIJOS.map((p, i) => [i, p] as const))('resgate no canto %i funciona com 150 ms de atraso', (_, canto) => {
  const mestre = new Partida(pessoas, { minutos: 10 }, 0), jogador = new Partida(pessoas, { minutos: 10 }, 0)
  const item = { ...canto, rota: [], com: null, ok: false, pausa: 60000 }
  mestre.estragos.renas = 0; mestre.soltos.renas = [item, { ...item, ok: true }]; mestre.token('a')!.itens = ['feno']
  Object.assign(mestre.token('a')!, { x: 300, y: 250 }); Object.assign(mestre.token('g')!, { x: 1300, y: 120 })
  jogador.receber(JSON.parse(JSON.stringify(mestre.retrato())), 'a')
  Object.assign(jogador.token('a')!, { x: 300, y: 250, ex: 0, ey: 0 })
  const fila: { em: number; f: () => void }[] = []
  let seq = 0, pediu = false
  const ordenar = (o: { t: 'ir'; para: { x: number; y: number } } | { t: 'fazer'; tipo: 'resgatar'; alvo: string }, em: number) => {
    const t = jogador.token('a')!, ordem = { q: 'a', s: ++seq, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, ...o }
    if (o.t === 'ir') jogador.ordem({ q: 'a', ...o })
    else { t.rota = []; t.dir = null }
    fila.push({ em: em + 150, f: () => mestre.ordem(ordem) })
  }
  ordenar({ t: 'ir', para: canto }, 0)
  for (let agora = 0; agora < 30000 && !mestre.token('a')!.leva; agora += 16) {
    mestre.avancar(agora); jogador.espelhar(16)
    if (agora % 200 < 16) { const e = JSON.parse(JSON.stringify(mestre.retrato())); fila.push({ em: agora + 150, f: () => jogador.receber(e, 'a', seq) }) }
    for (let i = 0; i < fila.length;) { if (fila[i].em <= agora) fila.splice(i, 1)[0].f(); else i++ }
    if (!pediu && jogador.acoes('a').some((a) => a.tipo === 'resgatar')) { pediu = true; ordenar({ t: 'fazer', tipo: 'resgatar', alvo: 'renas:0' }, agora) }
  }
  expect(pediu).toBe(true)
  expect(mestre.token('a')!.leva, `parou em ${mestre.token('a')!.x},${mestre.token('a')!.y} (${TEMPOS.resgatar} ms)`).toBe('renas:0')
})
