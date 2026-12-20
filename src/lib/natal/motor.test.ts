import { describe, expect, it } from 'vitest'
import {
  CELAS, DISJUNTOR, ESCONDERIJOS, FERRAMENTAS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_FERRAMENTAS, LISTA_OBJETIVOS, MOVEL_DA_TOCA, OBJETIVOS, PASSAGENS, PRESENTES_CAIDOS, SAIDA_PRISAO, SALAS, TOCAS,
  caminho, distancia, enxerga, livre, visao, type Objetivo, type Ponto,
} from './mapa'
import { ARMADILHAS, FORCA, Partida, TEMPOS, type Jogador } from './motor'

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
    for (const f of LISTA_FERRAMENTAS) expect(distancia(chega(FERRAMENTAS[f]), FERRAMENTAS[f]), f).toBeLessThan(FERRAMENTAS[f].raio)
    expect(PRESENTES_CAIDOS.every((q) => livre(q.x, q.y))).toBe(true)
    expect(distancia(chega(DISJUNTOR), DISJUNTOR)).toBeLessThan(DISJUNTOR.raio)
  })
  it('são 12 esconderijos, cada um com o seu móvel', () => {
    expect(TOCAS).toHaveLength(12)
    expect(MOVEL_DA_TOCA.slice(6).map((m) => m.tipo)).toEqual(['feno', 'cama', 'pinheiro', 'barris', 'piano', 'pilha'])
    expect(MOVEL_DA_TOCA.slice(0, 6).every((m) => m.tipo === 'armario')).toBe(true)
  })
  it('inícios, cantos e alçapões ficam em chão livre e ligado ao hall', () => {
    for (const p of [...ESCONDERIJOS, ...INICIO_AJUDANTES, ...INICIO_GRINCHES, ...PASSAGENS.flat(), SAIDA_PRISAO]) {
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
  it('ninguém anda durante a abertura', () => {
    const p = new Partida(pessoas, { minutos: 10 })
    p.mandar('a1', { x: 800, y: 600 }); p.avancar(-100)
    expect(p.token('a1')!).toMatchObject(INICIO_AJUDANTES[0])
  })
  it('conserto exige dois ajudantes até o fim', () => {
    const p = nova()
    por(p, 'g1', 300, 250); p.fazer('g1', 'sabotar', 'ceia'); esperar(p, TEMPOS.sabotar)
    expect(p.estragos.ceia).toBeDefined()
    por(p, 'g1', 800, 335); por(p, 'a1', 200, 125)
    esperar(p, TEMPOS.alerta); p.fazer('a1', 'pegar', 'ingredientes'); esperar(p, TEMPOS.pegar)
    expect(p.token('a1')!.itens).toEqual(['ingredientes'])
    por(p, 'a1', 300, 250)
    expect(motivo(p, 'a1', 'consertar')).toBe('falta um colega')
    por(p, 'a2', 260, 250); p.fazer('a1', 'consertar', 'ceia'); esperar(p, 2000)
    por(p, 'a2', 800, 700); esperar(p, 100)
    expect(p.token('a1')!.canal).toBeNull()
    por(p, 'a2', 260, 250); p.fazer('a1', 'consertar', 'ceia'); esperar(p, TEMPOS.consertar)
    expect(p.quantosEstragos()).toBe(0)
    expect(p.token('a1')!.itens).toEqual([])
  })
  it('cada conserto cobra o seu material', () => {
    const p = nova(), falta = (o: Objetivo, x: number, y: number) => { por(p, 'a1', x, y); por(p, 'a2', x, y); p.estragos[o] = 0; return motivo(p, 'a1', 'consertar') }
    expect(falta('ceia', 300, 250)).toMatch(/freezer/)
    expect(falta('aquecedor', 976, 130)).toMatch(/chave de fenda/)
    expect(falta('estrela', 800, 400)).toMatch(/estrela reserva/)
    expect(falta('presentes', 1322, 670)).toMatch(/agulha/)
    p.token('a2')!.itens = ['agulha']
    expect(motivo(p, 'a1', 'consertar')).toMatch(/laço/)
    p.token('a1')!.itens = ['laco']
    expect(motivo(p, 'a1', 'consertar')).toBeUndefined()
  })
  it('material só aparece depois do estrago', () => {
    const p = nova()
    por(p, 'a1', 200, 125)
    expect(p.acoes('a1').some((a) => a.tipo === 'pegar')).toBe(false)
  })
  it('com um ajudante só na partida, ele conserta sozinho', () => {
    const p = nova(pessoas.slice(0, 3))
    por(p, 'g1', 300, 250); p.fazer('g1', 'sabotar', 'ceia'); esperar(p, TEMPOS.sabotar)
    por(p, 'a1', 300, 250); p.token('a1')!.itens = ['ingredientes']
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
  it('saco rasgado: agulha e laço na própria sala, e costurar', () => {
    const p = nova()
    por(p, 'g1', 1322, 670); p.fazer('g1', 'sabotar', 'presentes'); esperar(p, TEMPOS.sabotar)
    por(p, 'a1', 1340, 775); p.fazer('a1', 'pegar', 'agulha'); esperar(p, TEMPOS.pegar)
    por(p, 'a2', 1415, 700); p.fazer('a2', 'pegar', 'laco'); esperar(p, TEMPOS.pegar)
    por(p, 'a1', 1322, 670); por(p, 'a2', 1300, 670); p.fazer('a1', 'consertar', 'presentes'); esperar(p, TEMPOS.consertar)
    expect(p.quantosEstragos()).toBe(0)
    expect(p.tokens.every((t) => !t.itens.length)).toBe(true)
  })
  it('são duas renas; com feno elas vêm, seguem sem cortar parede e voltam', () => {
    const p = nova()
    por(p, 'g1', 298, 725); p.fazer('g1', 'sabotar', 'renas'); esperar(p, TEMPOS.sabotar + TEMPOS.alerta); por(p, 'g1', 1300, 120)
    expect(p.soltos.renas).toHaveLength(2)
    for (let i = 0; i < 2; i++) {
      const rena = p.soltos.renas![i]
      Object.assign(rena, { x: i ? 640 : 560, y: i ? 240 : 335, rota: [], pausa: 0 })
      por(p, 'a1', rena.x, 335)
      if (i) por(p, 'a1', 640, 335)
      expect(motivo(p, 'a1', 'resgatar') ?? 'falta').toMatch(/falta/)
      p.token('a1')!.itens = ['feno']
      const antes = distancia(rena, p.token('a1')!); esperar(p, 1500)
      if (antes > 60) expect(distancia(rena, p.token('a1')!)).toBeLessThan(60)
      p.fazer('a1', 'resgatar', `renas:${i}`); esperar(p, TEMPOS.resgatar)
      expect(p.token('a1')!.leva).toBe(`renas:${i}`)
      p.mandar('a1', { x: 298, y: 725 })
      for (let k = 0; k < 400 && !rena.ok; k++) { const de = { x: rena.x, y: rena.y }; p.passo(p.agora + 50); expect(enxerga(de, rena, 100)).toBe(true); expect(distancia(rena, p.token('a1')!)).toBeLessThan(120) }
      expect(rena.ok).toBe(true)
      expect(p.token('a1')!.itens).toEqual([])
    }
    expect(p.quantosEstragos()).toBe(0)
  })
  it('quem cai larga a rena e o que levava', () => {
    const p = nova()
    p.estragos.renas = 0; p.soltos.renas = [0, 1].map(() => ({ x: 800, y: 335, rota: [], com: null, ok: false, pausa: 0 }))
    por(p, 'a1', 770, 335); por(p, 'g1', 740, 335); p.token('a1')!.itens = ['feno']
    p.fazer('a1', 'resgatar', 'renas:0'); esperar(p, TEMPOS.resgatar); p.fazer('g1', 'desmaiar', 'a1')
    expect(p.token('a1')!).toMatchObject({ leva: null, itens: [] })
    expect(p.soltos.renas[0].com).toBeNull()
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
    p.token('a1')!.itens = ['feno']; p.fazer('a1', 'resgatar', 'falsa:g1'); esperar(p, TEMPOS.resgatar)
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
  it('prisão no Porão: foge em 30 s, antes apertando F, ou com o colega pela grade', () => {
    const prender = () => {
      const p = nova()
      por(p, 'g1', 800, 335); por(p, 'a1', 770, 335); por(p, 'a2', 830, 335)
      p.fazer('a1', 'prender', 'g1'); esperar(p, TEMPOS.prender)
      expect(p.token('g1')!).toMatchObject(CELAS[0])
      return p
    }
    const p = prender(); esperar(p, TEMPOS.preso)
    expect(p.token('g1')!.fora).toBeNull()
    expect(p.token('g1')!).toMatchObject(SAIDA_PRISAO)
    expect(p.token('g1')!.imuneAte).toBeGreaterThan(p.agora)
    const q = prender()
    for (let i = 0; i < 20; i++) q.ordem({ q: 'g1', t: 'forca', n: 5 })
    esperar(q, TEMPOS.preso - 100 * FORCA.prisao)
    expect(q.token('g1')!.fora).toBeNull()
    const r = prender(); por(r, 'g2', SAIDA_PRISAO.x, SAIDA_PRISAO.y); r.fazer('g2', 'soltar', 'g1'); esperar(r, TEMPOS.soltar)
    expect(r.token('g1')!.fora).toBeNull()
  })
  it('agarrado se solta apertando F rápido', () => {
    const p = nova()
    por(p, 'g1', 800, 335); por(p, 'a1', 770, 335); por(p, 'a2', 830, 335)
    p.fazer('a1', 'prender', 'g1')
    for (let i = 0; i < Math.ceil(FORCA.soltar / 2); i++) { p.ordem({ q: 'g1', t: 'forca', n: 2 }); p.passo(p.agora + 200) }
    expect(p.agarrado(p.token('g1')!)).toBe(false)
    expect(p.token('g1')!.fora).toBeNull()
    expect(motivo(p, 'a1', 'prender')).toMatch(/ s$/)
  })
  it('armadilhas: duas por Grinch, só pegam ajudante e somem depois', () => {
    const p = nova()
    for (let i = 0; i < 3; i++) { por(p, 'g1', 700 + i * 100, 335); p.fazer('g1', 'armadilha', '') }
    expect(p.armadilhas).toHaveLength(ARMADILHAS)
    por(p, 'g2', 700, 335); esperar(p, 50)
    expect(p.armadilhas).toHaveLength(2)
    por(p, 'a1', 650, 335); p.mandar('a1', { x: 780, y: 335 }); esperar(p, 1000)
    expect(p.token('a1')!.fora?.tipo).toBe('armadilha')
    expect(p.armadilhas).toHaveLength(1)
    esperar(p, TEMPOS.armadilha)
    expect(p.token('a1')!.fora).toBeNull()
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
  it('desmaio passa sozinho em 5 s', () => {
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
    p.apagar('g1')
    expect(p.ve(p.token('a1')!, longe)).toBe(false)
    expect(p.ve(p.token('g1')!, longe)).toBe(true)
  })
  it('apagar derruba a casa toda, corredores também, e cada religada devolve só uma parte', () => {
    const p = nova(), corredor = { x: 300, y: 335 }
    p.apagar('a1')
    expect(p.apagao).toEqual([])
    p.ordem({ q: 'g1', s: 1, t: 'luz' })
    expect(p.tudoApagado()).toBe(true)
    expect([...SALAS.map((s) => ({ x: s.x + 20, y: s.y + 20 })), corredor].every((q) => p.semLuz(q))).toBe(true)
    por(p, 'a1', 505, 680)
    const religar = () => { p.fazer('a1', 'religar', ''); esperar(p, TEMPOS.religar) }
    religar()
    expect(p.apagao).toHaveLength(3)
    expect(p.semLuz(corredor)).toBe(false)
    expect(p.avisos[p.avisos.length - 1]).toMatchObject({ lado: 'ajudante', texto: expect.stringContaining('Energia parcial') })
    p.apagar('g1')
    expect(p.apagao, 'ainda em espera').toHaveLength(3)
    religar(); religar()
    expect(p.apagao).toEqual([])
    expect(p.avisos[p.avisos.length - 1].texto).toContain('casa toda')
  })
  it('com a energia ainda parcial, o Grinch pode apagar tudo de novo depois da espera', () => {
    const p = nova()
    p.apagar('g1'); por(p, 'a1', 505, 680); p.fazer('a1', 'religar', ''); esperar(p, TEMPOS.religar)
    esperar(p, TEMPOS.esperaLuz); p.apagar('g1')
    expect(p.tudoApagado()).toBe(true)
  })
  it('partida salva antes da 5.4 (apagão por ala) volta sem erro', () => {
    const p = nova()
    p.restaurar({ ...nova().retrato(), apagao: 'B' as never })
    expect(p.apagao).toEqual([])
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
    p.estragos.renas = 0; p.soltos.renas = [0, 1].map(() => ({ x: 800, y: 335, rota: [], com: null, ok: false, pausa: 60000 }))
    por(p, 'a1', 900, 335); p.token('a1')!.itens = ['feno']
    p.ordem({ q: 'a1', s: 1, t: 'fazer', tipo: 'resgatar', alvo: 'renas:0', x: 870.1, y: 335 }); esperar(p, TEMPOS.resgatar)
    expect(p.token('a1')!.leva).toBe('renas:0')
  })
  it('solto da prisão não fica preso na cela no aparelho do jogador', () => {
    const p = nova(), q = nova()
    por(p, 'g1', CELAS[0].x, CELAS[0].y); p.token('g1')!.fora = { tipo: 'preso', ate: 100 }
    q.receber(viaRede(p), 'g1', 5); esperar(p, 200)
    q.receber(viaRede(p), 'g1', 5); for (let i = 0; i < 30; i++) q.espelhar(50)
    expect(distancia(q.token('g1')!, SAIDA_PRISAO)).toBeLessThan(2)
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
  it('na abertura ninguém aparece disfarçado de rena', () => {
    const p = new Partida(pessoas, { minutos: 10 })
    expect(p.agora).toBeLessThan(0)
    expect(p.tokens.some((t) => p.disfarcado(t))).toBe(false)
  })
})
