import { describe, expect, it } from 'vitest'
import {
  DISJUNTOR, ESCONDERIJOS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_OBJETIVOS, MOVEL_DA_TOCA, OBJETIVOS, PASSAGENS, SALAS, TOCAS,
  caminho, distancia, enxerga, livre, visao, type Objetivo, type Ponto,
} from './mapa'
import { Partida, TEMPOS, type Jogador } from './motor'

const hall = { x: 800, y: 700 }
const chega = (p: Ponto) => { const r = caminho(hall, p); return r.length ? r[r.length - 1] : hall }
const pessoas: Jogador[] = [
  { id: 'g1', nome: 'G1', foto: null, papel: 'grinch' }, { id: 'g2', nome: 'G2', foto: null, papel: 'grinch' },
  { id: 'a1', nome: 'A1', foto: null, papel: 'ajudante' }, { id: 'a2', nome: 'A2', foto: null, papel: 'ajudante' },
]
const nova = (quem = pessoas) => new Partida(quem, { minutos: 10 }, 0, () => 0)
const por = (p: Partida, id: string, x: number, y: number) => Object.assign(p.token(id)!, { x, y, rota: [], dir: null })
const esperar = (p: Partida, ms: number) => p.avancar(p.agora + ms + 60)
const motivo = (p: Partida, id: string, tipo: string) => p.acoes(id).find((a) => a.tipo === tipo)?.motivo

describe('mapa', () => {
  it('toda sala, objetivo, esconderijo e disjuntor é alcançável a pé', () => {
    for (const s of SALAS) expect(distancia(chega({ x: s.x + s.w / 2, y: s.y + s.h / 2 }), { x: s.x + s.w / 2, y: s.y + s.h / 2 }), s.nome).toBeLessThan(70)
    for (const o of LISTA_OBJETIVOS) expect(distancia(chega(OBJETIVOS[o]), OBJETIVOS[o]), o).toBeLessThan(OBJETIVOS[o].raio)
    for (const a of TOCAS) expect(distancia(chega(a), a), a.nome).toBeLessThan(a.raio)
    expect(distancia(chega(DISJUNTOR), DISJUNTOR)).toBeLessThan(DISJUNTOR.raio)
  })
  it('são 12 esconderijos, cada um com o seu móvel', () => {
    expect(TOCAS).toHaveLength(12)
    expect(MOVEL_DA_TOCA.slice(6).map((m) => m.tipo)).toEqual(['feno', 'cama', 'pinheiro', 'barris', 'piano', 'pilha'])
    expect(MOVEL_DA_TOCA.slice(0, 6).every((m) => m.tipo === 'armario')).toBe(true)
  })
  it('inícios, cantos e alçapões ficam em chão livre e ligado ao hall', () => {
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
  it('ninguém anda na contagem inicial', () => {
    const p = new Partida(pessoas, { minutos: 10 })
    p.mandar('a1', { x: 800, y: 600 }); p.avancar(-100)
    expect(p.token('a1')!).toMatchObject(INICIO_AJUDANTES[0])
  })
  it('conserto exige dois ajudantes até o fim', () => {
    const p = nova()
    por(p, 'g1', 300, 250); p.fazer('g1', 'sabotar', 'ceia'); esperar(p, TEMPOS.sabotar)
    expect(p.estragos.ceia).toBeDefined()
    por(p, 'g1', 800, 335); por(p, 'a1', 300, 250)
    expect(motivo(p, 'a1', 'consertar')).toBe('falta um colega')
    por(p, 'a2', 260, 250); p.fazer('a1', 'consertar', 'ceia'); esperar(p, 4000)
    por(p, 'a2', 800, 700); esperar(p, 100)
    expect(p.token('a1')!.canal).toBeNull()
    por(p, 'a2', 260, 250); p.fazer('a1', 'consertar', 'ceia'); esperar(p, TEMPOS.consertar)
    expect(p.quantosEstragos()).toBe(0)
  })
  it('com um ajudante só na partida, ele conserta sozinho', () => {
    const p = nova(pessoas.slice(0, 3))
    por(p, 'g1', 300, 250); p.fazer('g1', 'sabotar', 'ceia'); esperar(p, TEMPOS.sabotar)
    por(p, 'a1', 300, 250)
    expect(p.acoes('a1').find((a) => a.tipo === 'consertar')?.motivo).toBeUndefined()
  })
  it('o alerta sai 5 s depois para os ajudantes; os Grinches sabem na hora', () => {
    const p = nova()
    por(p, 'g1', 976, 130); p.fazer('g1', 'sabotar', 'aquecedor'); esperar(p, TEMPOS.sabotar)
    expect(p.sabido('aquecedor', 'grinch')).toBe(true)
    expect(p.sabido('aquecedor', 'ajudante')).toBe(false)
    expect(p.avisos).toHaveLength(0)
    esperar(p, TEMPOS.alerta)
    expect(p.frio()).toBe(true)
    expect(p.avisos).toHaveLength(1)
  })
  it('andar cancela a sabotagem', () => {
    const p = nova()
    por(p, 'g1', 300, 250)
    p.fazer('g1', 'sabotar', 'ceia'); p.mandar('g1', { x: 400, y: 250 }); esperar(p, TEMPOS.sabotar)
    expect(p.quantosEstragos()).toBe(0)
  })
  it('presentes: cada ajudante leva um por vez até o saco', () => {
    const p = nova()
    por(p, 'g1', 1322, 670); p.fazer('g1', 'sabotar', 'presentes'); esperar(p, TEMPOS.sabotar)
    for (let i = 0; i < 3; i++) {
      const item = p.soltos.presentes![i]
      por(p, 'a1', item.x, item.y); p.fazer('a1', 'resgatar', `presentes:${i}`); esperar(p, TEMPOS.resgatar)
      expect(p.token('a1')!.leva).toBe(`presentes:${i}`)
      expect(p.acoes('a1').some((a) => a.tipo === 'resgatar')).toBe(false)
      expect(p.estragos.presentes).toBeDefined()
      por(p, 'a1', 1322, 670); esperar(p, 50)
    }
    expect(p.quantosEstragos()).toBe(0)
  })
  it('quem cai larga o que levava', () => {
    const p = nova()
    por(p, 'g1', 1322, 670); p.fazer('g1', 'sabotar', 'presentes'); esperar(p, TEMPOS.sabotar)
    const item = p.soltos.presentes![0]
    por(p, 'a1', item.x, item.y); p.fazer('a1', 'resgatar', 'presentes:0'); esperar(p, TEMPOS.resgatar)
    por(p, 'a1', 800, 335); por(p, 'g1', 830, 335); p.fazer('g1', 'desmaiar', 'a1')
    expect(p.token('a1')!.leva).toBeNull()
    expect(p.soltos.presentes![0]).toMatchObject({ com: null, x: 800, y: 335 })
  })
  it('renas soltas andam pela casa sem atravessar parede', () => {
    const p = nova()
    por(p, 'g1', 298, 725); p.fazer('g1', 'sabotar', 'renas'); esperar(p, TEMPOS.sabotar)
    const antes = { ...p.soltos.renas![0] }
    for (let i = 0; i < 400; i++) {
      const de = p.soltos.renas!.map((r) => ({ x: r.x, y: r.y }))
      p.passo(p.agora + 50)
      p.soltos.renas!.forEach((r, k) => expect(enxerga(de[k], r, 100)).toBe(true))
    }
    expect(distancia(antes, p.soltos.renas![0])).toBeGreaterThan(100)
  })
  it('disfarce: só com rena solta, engana o ajudante e cai quando tentam levar', () => {
    const p = nova()
    expect(p.acoes('g1').some((a) => a.tipo === 'disfarce')).toBe(false)
    por(p, 'g2', 298, 725); p.fazer('g2', 'sabotar', 'renas'); esperar(p, TEMPOS.sabotar)
    por(p, 'g1', 1000, 335); p.fazer('g1', 'disfarce', '')
    expect(p.disfarcado(p.token('g1')!)).toBe(true)
    expect(p.velocidade(p.token('g1')!)).toBeLessThan(p.velocidade(p.token('a1')!))
    por(p, 'a1', 970, 335); por(p, 'a2', 1030, 335)
    expect(p.acoes('a1').some((a) => a.tipo === 'prender')).toBe(false)
    expect(p.perigo(p.token('a1')!)).toBe(0)
    p.fazer('a1', 'resgatar', 'falsa:g1'); esperar(p, TEMPOS.resgatar)
    expect(p.disfarcado(p.token('g1')!)).toBe(false)
    expect(p.acoes('a1').some((a) => a.tipo === 'prender')).toBe(true)
  })
  it('prender exige dois; os dois presos juntos dão vitória aos ajudantes', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335)
    expect(motivo(p, 'a1', 'prender')).toBe('falta um colega')
    por(p, 'a2', 830, 335); p.fazer('a1', 'prender', 'g1'); esperar(p, TEMPOS.prender)
    expect(p.token('g1')!.fora?.tipo).toBe('preso')
    por(p, 'g2', 800, 335); p.fazer('a2', 'prender', 'g2'); esperar(p, TEMPOS.prender)
    expect(p.vencedor).toBe('ajudante')
  })
  it('Grinch preso foge sozinho em 30 s e fica imune por um tempo', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335); por(p, 'a2', 830, 335)
    p.fazer('a1', 'prender', 'g1'); esperar(p, TEMPOS.prender); esperar(p, TEMPOS.preso)
    expect(p.token('g1')!.fora).toBeNull()
    expect(motivo(p, 'a1', 'prender')).toMatch(/ s$/)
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
  it('desmaio passa sozinho em 20 s', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335)
    p.fazer('g1', 'desmaiar', 'a1')
    expect(p.token('a1')!.fora?.tipo).toBe('desmaiado')
    esperar(p, TEMPOS.desmaio)
    expect(p.token('a1')!.fora).toBeNull()
    expect(motivo(p, 'g1', 'desmaiar')).toBeTruthy()
  })
  it('esconderijo: só sem ajudante olhando, ninguém abre, sai em 20 s e o lugar descansa', () => {
    const p = nova()
    por(p, 'g1', 430, 125); por(p, 'a1', 380, 130)
    expect(motivo(p, 'g1', 'esconder')).toBe('estão olhando')
    por(p, 'a1', 800, 700); p.fazer('g1', 'esconder', '0')
    expect(p.token('g1')!.toca).toBe(0)
    expect(p.balanca(0)).toBe(false)
    por(p, 'a1', 430, 125); por(p, 'a2', 400, 130)
    expect(p.acoes('a1')).toHaveLength(0)
    expect(p.perigo(p.token('a1')!)).toBe(0)
    expect(p.balanca(0)).toBe(true)
    por(p, 'a1', 800, 700); por(p, 'a2', 760, 700); esperar(p, TEMPOS.toca)
    expect(p.token('g1')!.toca).toBeNull()
    expect(motivo(p, 'g1', 'esconder')).toMatch(/ s$/)
    p.fazer('g1', 'esconder', '0')
    expect(p.token('g1')!.toca).toBeNull()
  })
  it('alçapão leva ao outro lado', () => {
    const p = nova()
    por(p, 'g2', PASSAGENS[0][0].x, PASSAGENS[0][0].y); p.fazer('g2', 'passagem', '0:1')
    expect(distancia(p.token('g2')!, PASSAGENS[0][1])).toBe(0)
  })
  it('cochilo: vigiar parado um objetivo intacto dá sono; no corredor, não', () => {
    const p = nova()
    por(p, 'a1', 300, 250); por(p, 'a2', 800, 335); esperar(p, TEMPOS.sono)
    expect(p.token('a1')!.fora?.tipo).toBe('cochilo')
    expect(p.token('a2')!.fora).toBeNull()
    esperar(p, TEMPOS.cochilo)
    expect(p.token('a1')!.fora).toBeNull()
  })
  it('apagão encurta a visão do ajudante, não a do Grinch', () => {
    const p = nova()
    por(p, 'a1', 1300, 265); por(p, 'g1', 1300, 265)
    const longe = { x: 1180, y: 220 }
    expect(p.ve(p.token('a1')!, longe)).toBe(true)
    p.apagar('g1', 'B')
    expect(p.ve(p.token('a1')!, longe)).toBe(false)
    expect(p.ve(p.token('g1')!, longe)).toBe(true)
  })
  it('só os cinco estragos juntos dão vitória aos Grinches; o relógio, aos ajudantes', () => {
    const p = nova(), onde: Record<Objetivo, [number, number]> = { ceia: [300, 250], aquecedor: [976, 130], estrela: [800, 400], renas: [298, 725], presentes: [1322, 670] }
    for (const o of LISTA_OBJETIVOS) {
      expect(p.vencedor).toBeNull()
      por(p, 'g1', ...onde[o]); p.fazer('g1', 'sabotar', o); esperar(p, TEMPOS.sabotar)
    }
    expect(p.vencedor).toBe('grinch')
    const q = nova()
    q.passo(q.fim)
    expect(q.vencedor).toBe('ajudante')
  })
})

describe('rede', () => {
  const viaRede = (p: Partida) => JSON.parse(JSON.stringify(p.retrato()))
  it('o retrato passa por JSON, não leva foto nem nome e restaura a partida', () => {
    const p = nova()
    por(p, 'g1', 298, 725); p.fazer('g1', 'sabotar', 'renas'); esperar(p, TEMPOS.sabotar)
    const e = viaRede(p)
    expect(e.tokens[0]).not.toHaveProperty('foto')
    expect(e.tokens[0]).not.toHaveProperty('nome')
    const q = nova(); q.restaurar(e)
    expect(q.agora).toBe(p.agora)
    expect(q.soltos.renas).toEqual(p.soltos.renas)
    expect(q.token('g1')!.nome).toBe('G1')
  })
  it('espelho segue o mestre e termina no mesmo lugar', () => {
    const p = nova(), q = nova()
    por(p, 'a1', 800, 335); q.receber(viaRede(p), null)
    p.ordem({ q: 'a1', t: 'ir', para: { x: 400, y: 335 } }); q.receber(viaRede(p), null)
    for (let i = 0; i < 80; i++) { p.passo(p.agora + 50); q.espelhar(50) }
    q.receber(viaRede(p), null); for (let i = 0; i < 30; i++) q.espelhar(50)
    expect(distancia(p.token('a1')!, q.token('a1')!)).toBeLessThan(2)
  })
  it('quem anda não é puxado para trás por retrato atrasado', () => {
    const p = nova(), q = nova()
    por(p, 'a1', 800, 335); por(q, 'a1', 800, 335)
    const atrasado = viaRede(p)
    q.ordem({ q: 'a1', t: 'dir', dir: [-1, 0] }); for (let i = 0; i < 6; i++) q.espelhar(50)
    const x = q.token('a1')!.x
    q.receber(atrasado, 'a1', 10)
    expect(q.token('a1')!.x).toBe(x)
    expect(q.token('a1')!.dir).toEqual([-1, 0])
  })
  it('toque no limite do alcance vale mesmo com a posição arredondada', () => {
    const p = nova()
    por(p, 'g1', 1322, 670); p.fazer('g1', 'sabotar', 'presentes'); esperar(p, TEMPOS.sabotar)
    const i = p.soltos.presentes![0]
    Object.assign(i, { x: 800, y: 335 }); por(p, 'a1', 900, 335)
    p.ordem({ q: 'a1', s: 1, t: 'fazer', tipo: 'resgatar', alvo: 'presentes:0', x: 855.1, y: 335 }); esperar(p, TEMPOS.resgatar)
    expect(p.token('a1')!.leva).toBe('presentes:0')
  })
  it('ordem de movimento velha ou posição impossível são ignoradas', () => {
    const p = nova()
    por(p, 'a1', 800, 335)
    p.ordem({ q: 'a1', s: 20, t: 'dir', dir: null, x: 820, y: 335 })
    expect(p.token('a1')!.x).toBe(820)
    p.ordem({ q: 'a1', s: 10, t: 'dir', dir: [1, 0] })
    expect(p.token('a1')!.dir).toBeNull()
    p.ordem({ q: 'a1', s: 30, t: 'dir', dir: null, x: 1400, y: 335 })
    expect(p.token('a1')!.x).toBe(820)
  })
  it('na contagem inicial ninguém aparece disfarçado de rena', () => {
    const p = new Partida(pessoas, { minutos: 10 })
    expect(p.agora).toBeLessThan(0)
    expect(p.tokens.some((t) => p.disfarcado(t))).toBe(false)
  })
})
