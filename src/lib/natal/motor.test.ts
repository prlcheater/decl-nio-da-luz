import { describe, expect, it } from 'vitest'
import {
  ARMARIOS, DISJUNTOR, ESCONDERIJOS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_OBJETIVOS, OBJETIVOS, PASSAGENS, SALAS,
  caminho, distancia, enxerga, livre, visao, type Ponto,
} from './mapa'
import { Partida, TEMPOS, type Jogador } from './motor'

const hall = { x: 800, y: 700 }
const chega = (p: Ponto) => { const r = caminho(hall, p); return r.length ? r[r.length - 1] : hall }
const pessoas: Jogador[] = [
  { id: 'g1', nome: 'G1', foto: null, papel: 'grinch' }, { id: 'g2', nome: 'G2', foto: null, papel: 'grinch' },
  { id: 'a1', nome: 'A1', foto: null, papel: 'ajudante' }, { id: 'a2', nome: 'A2', foto: null, papel: 'ajudante' },
]
const nova = (meta = 5) => new Partida(pessoas, { minutos: 10, prender: 2, meta }, 0, () => 0)
const por = (p: Partida, id: string, x: number, y: number) => Object.assign(p.token(id)!, { x, y, rota: [] })
const esperar = (p: Partida, ms: number) => { for (let t = 0; t < ms + 60; t += 50) p.passo(p.agora + 50) }

describe('mapa', () => {
  it('toda sala, objetivo, armário e disjuntor é alcançável a pé', () => {
    for (const s of SALAS) expect(distancia(chega({ x: s.x + s.w / 2, y: s.y + s.h / 2 }), { x: s.x + s.w / 2, y: s.y + s.h / 2 }), s.nome).toBeLessThan(70)
    for (const o of LISTA_OBJETIVOS) expect(distancia(chega(OBJETIVOS[o]), OBJETIVOS[o]), o).toBeLessThan(OBJETIVOS[o].raio)
    for (const a of ARMARIOS) expect(distancia(chega(a), a)).toBeLessThan(48)
    expect(distancia(chega(DISJUNTOR), DISJUNTOR)).toBeLessThan(DISJUNTOR.raio)
  })
  it('inícios, esconderijos e alçapões ficam em chão livre e ligado ao hall', () => {
    for (const p of [...ESCONDERIJOS, ...INICIO_AJUDANTES, ...INICIO_GRINCHES, ...PASSAGENS.flat()]) {
      expect(livre(p.x, p.y), JSON.stringify(p)).toBe(true)
      expect(caminho(hall, p).length, JSON.stringify(p)).toBeGreaterThan(0)
    }
  })
  it('parede corta a visão e a porta deixa ver', () => {
    expect(enxerga({ x: 640, y: 335 }, { x: 640, y: 270 }, 300)).toBe(true)
    expect(enxerga({ x: 500, y: 335 }, { x: 500, y: 270 }, 300)).toBe(false)
    expect(visao({ x: 300, y: 335 }, 300).every((p) => distancia(p, { x: 300, y: 335 }) <= 300.01)).toBe(true)
  })
})

describe('partida', () => {
  it('queima e refaz o peru', () => {
    const p = nova()
    por(p, 'g1', 300, 250)
    p.fazer('g1', 'sabotar', 'ceia'); esperar(p, TEMPOS.sabotar)
    expect(p.estragos.has('ceia')).toBe(true)
    por(p, 'a1', 300, 250)
    p.fazer('a1', 'consertar', 'ceia'); esperar(p, TEMPOS.consertar)
    expect(p.estragos.size).toBe(0)
  })
  it('andar cancela a sabotagem', () => {
    const p = nova()
    por(p, 'g1', 300, 250)
    p.fazer('g1', 'sabotar', 'ceia'); p.mandar('g1', { x: 400, y: 250 }); esperar(p, TEMPOS.sabotar)
    expect(p.estragos.size).toBe(0)
  })
  it('renas fogem e só voltam quando as três são resgatadas', () => {
    const p = nova()
    por(p, 'g1', 298, 725)
    p.fazer('g1', 'sabotar', 'renas'); esperar(p, TEMPOS.sabotar)
    const onde = [...p.soltos.renas!] as number[]
    expect(new Set(onde).size).toBe(3)
    onde.forEach((e, i) => {
      expect(p.estragos.has('renas')).toBe(true)
      por(p, 'a1', ESCONDERIJOS[e].x, ESCONDERIJOS[e].y)
      p.fazer('a1', 'resgatar', `renas:${i}`); esperar(p, TEMPOS.resgatar)
    })
    expect(p.estragos.size).toBe(0)
  })
  it('prender exige dois ajudantes; com todos os Grinches presos, ajudantes vencem', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335)
    p.fazer('a1', 'prender', 'g1'); esperar(p, TEMPOS.prender)
    expect(p.token('g1')!.fora).toBeNull()
    por(p, 'a2', 830, 335)
    p.fazer('a1', 'prender', 'g1'); esperar(p, TEMPOS.prender)
    expect(p.token('g1')!.fora?.tipo).toBe('preso')
    por(p, 'g2', 800, 335)
    p.fazer('a2', 'prender', 'g2'); esperar(p, TEMPOS.prender)
    expect(p.vencedor).toBe('ajudante')
  })
  it('Grinch agarrado não foge, mas escapa se apagar um dos dois', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335); por(p, 'a2', 830, 335)
    p.fazer('a1', 'prender', 'g1'); p.mandar('g1', { x: 400, y: 335 }); esperar(p, 500)
    expect(p.token('g1')!.x).toBe(800)
    p.fazer('g1', 'desmaiar', 'a2'); esperar(p, 100)
    expect(p.agarrado(p.token('g1')!)).toBe(false)
    p.mandar('g1', { x: 400, y: 335 }); esperar(p, 1000)
    expect(p.token('g1')!.x).toBeLessThan(650)
  })
  it('Grinch anda mais rápido que o ajudante', () => {
    const p = nova()
    expect(p.velocidade(p.token('g1')!)).toBeGreaterThan(p.velocidade(p.token('a1')!))
  })
  it('desmaio passa sozinho e deixa imune por um tempo', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335)
    p.fazer('g1', 'desmaiar', 'a1')
    expect(p.token('a1')!.fora?.tipo).toBe('desmaiado')
    esperar(p, TEMPOS.desmaio)
    expect(p.token('a1')!.fora).toBeNull()
    expect(p.acoes('g1').find((a) => a.tipo === 'desmaiar')?.motivo).toBeTruthy()
  })
  it('armário esconde até alguém revistar, e o alçapão leva ao outro lado', () => {
    const p = nova()
    por(p, 'g1', 430, 125); p.fazer('g1', 'esconder', '0')
    por(p, 'a1', 430, 125)
    expect(p.acoes('a1').some((a) => a.tipo === 'prender')).toBe(false)
    p.fazer('a1', 'revistar', '0'); esperar(p, TEMPOS.revistar)
    expect(p.token('g1')!.armario).toBeNull()
    por(p, 'g2', PASSAGENS[0][0].x, PASSAGENS[0][0].y); p.fazer('g2', 'passagem', '0:1')
    expect(distancia(p.token('g2')!, PASSAGENS[0][1])).toBe(0)
  })
  it('apagão encurta a visão do ajudante, não a do Grinch', () => {
    const p = nova()
    por(p, 'a1', 1300, 265); por(p, 'g1', 1300, 265)
    const longe = { x: 1180, y: 200 }
    expect(p.ve(p.token('a1')!, longe)).toBe(true)
    p.apagar('g1', 'B')
    expect(p.ve(p.token('a1')!, longe)).toBe(false)
    expect(p.ve(p.token('g1')!, longe)).toBe(true)
  })
  it('meta de estragos dá vitória aos Grinches; o relógio, aos ajudantes', () => {
    const p = nova(1)
    por(p, 'g1', 976, 130); p.fazer('g1', 'sabotar', 'aquecedor'); esperar(p, TEMPOS.sabotar)
    expect(p.vencedor).toBe('grinch')
    const q = nova()
    q.passo(q.fim)
    expect(q.vencedor).toBe('ajudante')
  })
})
