// Regras e movimento do Declínio do Natal. Sem DOM e sem banco.
// O aparelho do mestre roda a partida de verdade (`passo`). Os outros guardam um espelho
// dela: recebem retratos (`receber`) e só continuam os movimentos entre um e outro
// (`espelhar`). Tempos em milissegundos, no relógio da própria partida: 0 é o início.
import {
  ALAS, BAIAS, CELAS, DISJUNTOR, ESCONDERIJOS, FERRAMENTAS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_FERRAMENTAS, LISTA_OBJETIVOS, NOME_ALA, OBJETIVOS,
  PASSAGENS, SAIDA_PRISAO, TOCAS, alaEm, caminho, distancia, enxerga, livre, retaLivre, salaEm, type Ala, type Ferramenta, type Objetivo, type Ponto,
} from './mapa'

export type Papel = 'grinch' | 'ajudante'
export interface Jogador { id: string; nome: string; foto: string | null; papel: Papel; controle?: string | null }
export interface Config { minutos: number }
export type TipoAcao = 'sabotar' | 'consertar' | 'resgatar' | 'religar' | 'desmaiar' | 'acordar' | 'prender' | 'soltar'
  | 'esconder' | 'sair' | 'passagem' | 'disfarce' | 'pegar' | 'armadilha'
export interface Acao { tipo: TipoAcao; alvo: string; rotulo: string; duracao: number; motivo?: string }
export interface Aviso { n: number; texto: string; lado: Papel }
export interface Fora { tipo: 'desmaiado' | 'cochilo' | 'preso' | 'armadilha'; ate: number }
interface Andante extends Ponto { rota: Ponto[]; ex?: number; ey?: number }
/** Rena fora do lugar. `com`: quem está levando; `ok`: já voltou. */
export interface Item extends Andante { com: string | null; ok: boolean; pausa: number }
/** O que muda num personagem durante a partida (vai pela rede). */
export interface Corpo extends Andante {
  id: string
  /** Direção do teclado, enquanto a tecla está apertada. */
  dir: [number, number] | null
  fora: Fora | null
  imuneAte: number
  esperaAte: number
  toca: number | null
  tocaAte: number
  disfarceAte: number
  disfarceLivre: number
  leva: string | null
  /** O que pegou para consertar. */
  itens: Ferramenta[]
  /** Apertos de F enquanto o seguram. */
  forca: number
  /** Armadilhas que ainda pode deixar. */
  armadilhas: number
  canal: (Acao & { inicio: number }) | null
  /** Último lugar em que ficou parado, para o cochilo. */
  ancora: Ponto & { desde: number }
  /** Última ordem recebida do aparelho do jogador. */
  seq: number
}
export interface Token extends Corpo, Jogador {}
export interface Estado {
  agora: number
  tokens: Corpo[]
  /** Objetivo estragado e a hora em que os ajudantes ficam sabendo. */
  estragos: Partial<Record<Objetivo, number>>
  soltos: { renas?: Item[] }
  armadilhas: Ponto[]
  tocas: Record<number, number>
  /** Alas sem luz. Todas = a casa inteira, corredores também. */
  apagao: Ala[]
  luzLivre: number
  vencedor: Papel | null
  avisos: Aviso[]
  n: number
}
export type Ordem = { q: string; s?: number; x?: number; y?: number } & (
  | { t: 'ir'; para: Ponto } | { t: 'dir'; dir: [number, number] | null } | { t: 'fazer'; tipo: TipoAcao; alvo: string } | { t: 'luz' } | { t: 'forca'; n: number })

export const TEMPOS = {
  abertura: 13000, sabotar: 3500, consertar: 4000, pegar: 700, resgatar: 600, religar: 1800, acordar: 2000, prender: 3000, soltar: 2500,
  desmaio: 5000, armadilha: 4000, folegoSolto: 4000, esperaDesmaiar: 35000, imune: 8000, preso: 30000, esperaLuz: 40000, alerta: 5000,
  toca: 20000, descansoToca: 20000, disfarce: 15000, esperaDisfarce: 20000, sono: 15000, cochilo: 5000,
}
/** Apertos de F para escapar de quem segura, e quanto cada um encurta a prisão (ms). */
export const FORCA = { soltar: 18, prisao: 200 }
/** Quantas alas voltam a cada vez que religam a energia. */
const ALAS_POR_VEZ = 2
/** Armadilhas de cada Grinch por partida. */
export const ARMADILHAS = 2
// Os Grinches são poucos: andam cerca de 10% mais rápido.
const VELOCIDADE = { grinch: 176, ajudante: 160, rena: 88, renaComFome: 130 }
const PERTO = 62
/** Distância em que a rena sente o feno, e a que ela para de quem o segura. */
const CHEIRO = 190, JUNTO = 36
/** Para soltar o colega pela grade da cela. */
const GRADE = 84
const PISOU = 20
/** Tolerância de distância nas ordens da rede: a posição chega arredondada e com atraso. */
const FOLGA_REDE = 8
/** Andar menos que isto não conta como circular. */
const FOLGA_SONO = 90
export const ALCANCE = { grinch: 430, ajudante: 232, escuro: 95, sininho: 130, balanco: 75 }

const SABOTAR: Record<Objetivo, string> = {
  ceia: 'Queimar o peru', aquecedor: 'Desligar o aquecedor', estrela: 'Roubar a estrela', renas: 'Soltar as renas', presentes: 'Rasgar o saco de presentes',
}
const CONSERTAR: Partial<Record<Objetivo, string>> = { ceia: 'Cozinhar outro peru', aquecedor: 'Consertar o aquecedor', estrela: 'Pôr a estrela reserva', presentes: 'Costurar o saco' }
const ESTRAGOU: Record<Objetivo, string> = {
  ceia: 'Nossa, o peru queimou!', aquecedor: 'Que frio! Desligaram o aquecedor!', estrela: 'Essa não! Roubaram a estrela da árvore!',
  renas: 'As renas fugiram do estábulo!', presentes: 'Rasgaram o saco de presentes!',
}
const VOLTOU: Record<Objetivo, string> = {
  ceia: 'Boa! O peru foi assado novamente!', aquecedor: 'Ufa! O aquecedor voltou a funcionar!', estrela: 'Que linda! A árvore tem estrela de novo!',
  renas: 'Boa! Todas as renas estão em casa!', presentes: 'O saco de presentes foi costurado!',
}

/** Anda pela rota; devolve o que sobrou do passo. */
function seguirRota(a: Andante, passo: number) {
  while (passo > 0 && a.rota.length) {
    const p = a.rota[0], d = distancia(a, p)
    if (d <= passo) { a.x = p.x; a.y = p.y; a.rota.shift(); passo -= d }
    else { a.x += ((p.x - a.x) / d) * passo; a.y += ((p.y - a.y) / d) * passo; passo = 0 }
  }
}

export class Partida {
  tokens: Token[]
  agora: number
  estragos: Estado['estragos'] = {}
  soltos: Estado['soltos'] = {}
  tocas: Estado['tocas'] = {}
  armadilhas: Ponto[] = []
  apagao: Ala[] = []
  luzLivre = 0
  vencedor: Papel | null = null
  avisos: Aviso[] = []
  readonly fim: number
  /** Quantos ajudantes um conserto ou uma prisão exige. */
  readonly dupla: number
  private n = 0

  constructor(jogadores: Jogador[], config: Config, inicio = -TEMPOS.abertura, private sorteio = Math.random) {
    const ordem = { grinch: 0, ajudante: 0 }
    this.agora = inicio
    this.tokens = jogadores.map((j) => {
      const lugares = j.papel === 'grinch' ? INICIO_GRINCHES : INICIO_AJUDANTES
      const lugar = lugares[ordem[j.papel]++ % lugares.length]
      return {
        ...j, ...lugar, rota: [], dir: null, fora: null, imuneAte: 0, esperaAte: 0, toca: null, tocaAte: 0, disfarceAte: 0, disfarceLivre: 0,
        leva: null, itens: [], forca: 0, armadilhas: j.papel === 'grinch' ? ARMADILHAS : 0, canal: null, ancora: { ...lugar, desde: 0 }, seq: 0,
      }
    })
    this.fim = config.minutos * 60000
    this.dupla = Math.min(2, ordem.ajudante)
  }

  token(id: string) { return this.tokens.find((t) => t.id === id) }
  ativo(t: Token) { return !t.fora && !this.vencedor && this.agora >= 0 }
  /** Sendo preso agora: não anda nem foge, mas ainda pode apagar quem segura. */
  agarrado(t: Token) { return this.tokens.some((a) => a.canal?.tipo === 'prender' && a.canal.alvo === t.id) }
  disfarcado(t: Token) { return t.disfarceAte > Math.max(0, this.agora) }
  quantosEstragos() { return Object.keys(this.estragos).length }
  /** O alerta já saiu? Os Grinches sabem na hora. */
  sabido(o: Objetivo, papel?: Papel) { const em = this.estragos[o]; return em !== undefined && (papel === 'grinch' || this.agora >= em) }
  frio() { return this.sabido('aquecedor') }
  renasSoltas() { return !!this.soltos.renas?.some((r) => !r.ok) }
  /** Este ajudante já sabe que o conserto precisa disto? */
  precisa(t: Token, f: Ferramenta) {
    const o = FERRAMENTAS[f].para
    return this.estragos[o] !== undefined && (this.sabido(o) || this.ve(t, OBJETIVOS[o]))
  }
  /** Alguém chegou perto de um esconderijo ocupado? */
  balanca(i: number) {
    return this.tokens.some((t) => t.toca === i) && this.tokens.some((a) => a.papel === 'ajudante' && !a.fora && distancia(a, TOCAS[i]) <= ALCANCE.balanco && enxerga(a, TOCAS[i], ALCANCE.balanco))
  }
  /** Segundos até cochilar, quando já está perto (só para avisar). */
  sono(t: Token) {
    const falta = TEMPOS.sono - (this.agora - t.ancora.desde)
    return this.ativo(t) && this.guardando(t) && falta <= 6000 ? Math.max(1, Math.ceil(falta / 1000)) : 0
  }

  private avisar(texto: string, lado: Papel) { this.avisos = [...this.avisos.slice(-3), { n: ++this.n, texto, lado }] }
  private livreParaAndar(t: Token) { return this.ativo(t) && t.toca === null && !this.agarrado(t) }
  /** Parado na sala de um objetivo intacto, sem estar fazendo nada. */
  private guardando(t: Token) {
    if (t.papel !== 'ajudante' || t.canal || t.leva) return false
    const sala = salaEm(t)?.nome
    return LISTA_OBJETIVOS.some((o) => OBJETIVOS[o].sala === sala && this.estragos[o] === undefined)
  }

  /** Toda jogada passa por aqui, venha da tela ou da rede. */
  ordem(o: Ordem) {
    const t = this.token(o.q)
    if (!t) return
    const movimento = o.t === 'ir' || o.t === 'dir'
    // Pela rede as ordens podem chegar trocadas: movimento velho não vale mais.
    if (o.s !== undefined) { if (o.s <= t.seq && movimento) return; t.seq = Math.max(t.seq, o.s) }
    // O aparelho do jogador diz onde ele está; vale se for plausível.
    if (o.x !== undefined && o.y !== undefined && this.livreParaAndar(t) && distancia(t, { x: o.x, y: o.y }) < 140 && livre(o.x, o.y)) { t.x = o.x; t.y = o.y }
    if (o.t === 'ir') this.mandar(t.id, o.para)
    else if (o.t === 'dir') this.direcao(t.id, o.dir)
    else if (o.t === 'fazer') this.fazer(t.id, o.tipo, o.alvo, o.s === undefined ? 0 : FOLGA_REDE)
    else if (o.t === 'luz') this.apagar(t.id)
    else this.debater(t, o.n)
  }

  /** Toque no mapa: vai até lá pelo caminho livre. */
  mandar(id: string, destino: Ponto) {
    const t = this.token(id)
    if (!t || !this.livreParaAndar(t)) return
    t.canal = null; t.dir = null
    t.rota = caminho(t, destino)
  }

  /** Apertos de F: escapa de quem segura ou encurta a prisão. */
  private debater(t: Token, n: number) {
    const apertos = Math.max(0, Math.min(5, Math.floor(n) || 0))
    if (t.papel !== 'grinch' || this.vencedor) return
    if (t.fora?.tipo === 'preso') { t.fora = { ...t.fora, ate: t.fora.ate - apertos * FORCA.prisao }; return }
    if (t.fora || !this.agarrado(t)) return
    t.forca += apertos
    if (t.forca < FORCA.soltar) return
    for (const a of this.tokens) if (a.canal?.tipo === 'prender' && a.canal.alvo === t.id) a.canal = null
    t.forca = 0
    t.imuneAte = Math.max(t.imuneAte, this.agora + TEMPOS.folegoSolto)
    this.avisar(`${t.nome} se soltou!`, 'grinch')
  }

  /** Teclado: anda na direção até soltar. */
  direcao(id: string, dir: [number, number] | null) {
    const t = this.token(id)
    if (!t) return
    if (!dir || !this.livreParaAndar(t)) { t.dir = null; return }
    t.canal = null; t.rota = []; t.dir = dir
  }

  velocidade(t: Token) {
    if (this.disfarcado(t)) return VELOCIDADE.rena
    return VELOCIDADE[t.papel] * (t.papel === 'ajudante' && this.frio() ? 0.85 : 1)
  }

  /** Corredor só fica sem luz com a casa toda apagada. */
  semLuz(p: Ponto) {
    const ala = alaEm(p)
    return ala ? this.apagao.includes(ala) : this.tudoApagado()
  }
  tudoApagado() { return this.apagao.length === ALAS.length }

  /** Este token vê aquele ponto agora? No escuro, o ajudante só enxerga de perto. */
  ve(t: Token, p: Ponto) {
    const escuro = t.papel === 'ajudante' && this.apagao.length > 0 && (this.semLuz(p) || this.semLuz(t))
    return enxerga(t, p, escuro ? ALCANCE.escuro : ALCANCE[t.papel])
  }
  private vigiado(t: Token) { return this.tokens.some((a) => a.papel === 'ajudante' && !a.fora && this.ve(a, t)) }

  /** Tudo o que o token pode fazer onde está. `motivo` = existe, mas ainda não dá. */
  acoes(id: string, folga = 0): Acao[] {
    const t = this.token(id)
    if (!t || !this.ativo(t)) return []
    const lista: Acao[] = []
    const por = (tipo: TipoAcao, alvo: string | number, rotulo: string, duracao = 0, motivo?: string) =>
      lista.push({ tipo, alvo: String(alvo), rotulo, duracao, motivo })
    const faltam = (ate: number) => (ate > this.agora ? `${Math.ceil((ate - this.agora) / 1000)} s` : undefined)
    if (t.toca !== null) { por('sair', '', 'Sair do esconderijo'); return lista }
    const perto = (p: Ponto, raio = PERTO) => distancia(t, p) <= raio + folga && enxerga(t, p, raio + folga)

    if (t.papel === 'grinch') {
      const seguro = this.agarrado(t) ? 'seguraram você' : undefined
      const visto = seguro ?? (this.vigiado(t) ? 'estão olhando' : undefined)
      for (const a of this.tokens) if (a.papel === 'ajudante' && !a.fora && perto(a)) por('desmaiar', a.id, `Apagar ${a.nome}`, 0, faltam(Math.max(t.esperaAte, a.imuneAte)))
      for (const a of this.tokens) if (a !== t && a.papel === 'grinch' && a.fora && perto(a, GRADE)) por('soltar', a.id, `Soltar ${a.nome}`, TEMPOS.soltar)
      for (const o of LISTA_OBJETIVOS) if (this.estragos[o] === undefined && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio + folga) por('sabotar', o, SABOTAR[o], TEMPOS.sabotar)
      PASSAGENS.forEach((par, i) => par.forEach((p, lado) => { if (perto(p, 40)) por('passagem', `${i}:${1 - lado}`, 'Entrar no alçapão', 0, seguro) }))
      TOCAS.forEach((p, i) => {
        if (distancia(t, p) <= p.raio + folga) por('esconder', i, `Esconder: ${p.nome}`, 0, visto ?? (this.tokens.some((x) => x.toca === i) ? 'ocupado' : faltam(this.tocas[i] ?? 0)))
      })
      if (this.renasSoltas() && !this.disfarcado(t)) por('disfarce', '', 'Virar rena', 0, visto ?? faltam(t.disfarceLivre))
      if (t.armadilhas > 0) por('armadilha', '', `Deixar armadilha (${t.armadilhas})`, 0, seguro ?? (this.armadilhas.some((a) => distancia(a, t) < 60) ? 'já tem uma aqui' : undefined))
    } else {
      for (const a of this.tokens) if (a.papel === 'grinch' && !a.fora && a.toca === null && !this.disfarcado(a) && perto(a)) {
        por('prender', a.id, `Prender ${a.nome}`, TEMPOS.prender, this.juntos(a, PERTO + 10 + folga) < this.dupla ? 'falta um colega' : faltam(a.imuneAte))
      }
      for (const a of this.tokens) if (a !== t && a.papel === 'ajudante' && (a.fora?.tipo === 'desmaiado' || a.fora?.tipo === 'armadilha') && perto(a)) por('acordar', a.id, `${a.fora.tipo === 'armadilha' ? 'Soltar' : 'Acordar'} ${a.nome}`, TEMPOS.acordar)
      for (const f of LISTA_FERRAMENTAS) {
        const q = FERRAMENTAS[f]
        if (!t.itens.includes(f) && !(f === 'feno' && t.leva) && distancia(t, q) <= q.raio + folga && this.precisa(t, f)) por('pegar', f, q.pegar, TEMPOS.pegar)
      }
      for (const o of LISTA_OBJETIVOS) {
        const rotulo = CONSERTAR[o]
        if (rotulo && this.estragos[o] !== undefined && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio + folga) {
          const equipe = this.equipe(OBJETIVOS[o], OBJETIVOS[o].raio + folga)
          const falta = LISTA_FERRAMENTAS.find((f) => FERRAMENTAS[f].para === o && !equipe.some((a) => a.itens.includes(f)))
          por('consertar', o, rotulo, TEMPOS.consertar, falta ? FERRAMENTAS[falta].falta : equipe.length < this.dupla ? 'falta um colega' : undefined)
        }
      }
      if (!t.leva) {
        const semFeno = t.itens.includes('feno') ? undefined : FERRAMENTAS.feno.falta
        this.soltos.renas?.forEach((e, i) => { if (!e.ok && !e.com && perto(e, 70)) por('resgatar', `renas:${i}`, 'Dar feno à rena', TEMPOS.resgatar, semFeno) })
        // Parece uma rena como as outras, até alguém tentar levar.
        for (const a of this.tokens) if (a.papel === 'grinch' && !a.fora && this.disfarcado(a) && perto(a, 70)) por('resgatar', `falsa:${a.id}`, 'Dar feno à rena', TEMPOS.resgatar, semFeno)
      }
      if (this.apagao.length && distancia(t, DISJUNTOR) <= DISJUNTOR.raio + folga) por('religar', '', this.tudoApagado() ? 'Religar a energia' : 'Religar mais uma parte', TEMPOS.religar)
    }
    return lista
  }

  private equipe(p: Ponto, raio: number) {
    return this.tokens.filter((a) => a.papel === 'ajudante' && !a.fora && distancia(a, p) <= raio && enxerga(a, p, raio))
  }
  private juntos(p: Ponto, raio: number) { return this.equipe(p, raio).length }

  fazer(id: string, tipo: TipoAcao, alvo: string, folga = 0) {
    const t = this.token(id), acao = this.acoes(id, folga).find((a) => a.tipo === tipo && a.alvo === alvo)
    if (!t || !acao || acao.motivo) return
    t.rota = []; t.dir = null
    if (t.papel === 'grinch' && tipo !== 'disfarce') this.tirarDisfarce(t)
    if (acao.duracao) t.canal = { ...acao, inicio: this.agora }
    else this.concluir(t, acao)
  }

  /** Corta a luz da casa inteira, de qualquer lugar. Também vale com a energia parcial. */
  apagar(id: string) {
    const t = this.token(id)
    if (!t || t.papel !== 'grinch' || !this.ativo(t) || this.tudoApagado() || this.agora < this.luzLivre) return
    this.apagao = [...ALAS]
    this.avisar('Acabou a luz! Religuem a energia no Porão!', 'grinch')
  }

  private tirarDisfarce(t: Token) {
    if (this.disfarcado(t)) { t.disfarceAte = 0; t.disfarceLivre = this.agora + TEMPOS.esperaDisfarce }
  }
  private sairDaToca(t: Token) {
    if (t.toca === null) return
    this.tocas[t.toca] = this.agora + TEMPOS.descansoToca
    t.toca = null
  }
  private derrubar(t: Token, fora: Fora) {
    t.fora = fora; t.rota = []; t.dir = null; t.canal = null; t.itens = []; t.forca = 0
    this.sairDaToca(t); this.tirarDisfarce(t)
    const item = this.itemLevado(t)
    if (item) { item.com = null; item.x = t.x; item.y = t.y; item.rota = []; item.pausa = this.agora + 2000 }
    t.leva = null
  }
  private itemLevado(t: Token) {
    return t.leva ? this.soltos.renas?.[Number(t.leva.split(':')[1])] : undefined
  }

  private concluir(t: Token, { tipo, alvo }: Acao) {
    const outro = this.token(alvo)
    if (tipo === 'sabotar') {
      const o = alvo as Objetivo
      this.estragos[o] = this.agora + TEMPOS.alerta
      if (o === 'renas') this.soltos.renas = this.fugir()
      if (this.quantosEstragos() === LISTA_OBJETIVOS.length) { this.avisar(ESTRAGOU[o], 'grinch'); this.vencedor = 'grinch' }
    } else if (tipo === 'consertar') {
      this.arrumar(alvo as Objetivo)
    } else if (tipo === 'pegar') {
      t.itens = [...t.itens, alvo as Ferramenta]
    } else if (tipo === 'armadilha') {
      t.armadilhas--
      this.armadilhas = [...this.armadilhas, { x: t.x, y: t.y }]
    } else if (tipo === 'resgatar') {
      const [s, i] = alvo.split(':')
      if (s === 'falsa') {
        const g = this.token(i)
        if (g) { this.tirarDisfarce(g); this.avisar(`Essa rena era ${g.nome}!`, 'ajudante') }
        return
      }
      t.leva = alvo
      const item = this.itemLevado(t)
      if (item) { item.com = t.id; item.rota = [] }
    } else if (tipo === 'religar') {
      const voltou: Ala[] = [], resta = [...this.apagao]
      while (resta.length && voltou.length < ALAS_POR_VEZ) voltou.push(...resta.splice(Math.floor(this.sorteio() * resta.length), 1))
      this.apagao = resta; this.luzLivre = this.agora + TEMPOS.esperaLuz
      this.avisar(resta.length ? `Energia parcial! Voltou a luz: ${voltou.map((a) => NOME_ALA[a]).join('; ')}.` : 'Boa! A energia voltou na casa toda!', 'ajudante')
    } else if (tipo === 'desmaiar' && outro) {
      this.derrubar(outro, { tipo: 'desmaiado', ate: this.agora + TEMPOS.desmaio })
      t.esperaAte = this.agora + TEMPOS.esperaDesmaiar
      this.avisar(`${outro.nome} foi tirar uma soneca.`, 'grinch')
    } else if (tipo === 'acordar' && outro) {
      this.levantar(outro)
      this.avisar(`${outro.nome} está de pé!`, 'ajudante')
    } else if (tipo === 'prender' && outro) {
      const presos = this.tokens.filter((x) => x.fora?.tipo === 'preso')
      this.derrubar(outro, { tipo: 'preso', ate: this.agora + TEMPOS.preso })
      Object.assign(outro, CELAS.find((c) => !presos.some((x) => x.x === c.x)) ?? CELAS[0])
      this.avisar(`${outro.nome} foi para a prisão do Porão!`, 'ajudante')
      if (this.tokens.every((x) => x.papel !== 'grinch' || x.fora)) this.vencedor = 'ajudante'
    } else if (tipo === 'soltar' && outro) {
      this.levantar(outro)
      this.avisar(`${outro.nome} foi solto da prisão!`, 'grinch')
    } else if (tipo === 'esconder') {
      this.tirarDisfarce(t)
      t.toca = Number(alvo); t.tocaAte = this.agora + TEMPOS.toca
    } else if (tipo === 'sair') {
      this.sairDaToca(t)
    } else if (tipo === 'disfarce') {
      t.disfarceAte = this.agora + TEMPOS.disfarce
    } else if (tipo === 'passagem') {
      const [par, lado] = alvo.split(':').map(Number)
      t.x = PASSAGENS[par][lado].x; t.y = PASSAGENS[par][lado].y
    }
  }

  private levantar(t: Token) {
    if (t.fora?.tipo === 'preso') Object.assign(t, SAIDA_PRISAO)
    t.fora = null; t.imuneAte = this.agora + TEMPOS.imune; t.ancora = { x: t.x, y: t.y, desde: this.agora }
  }

  private arrumar(o: Objetivo) {
    delete this.estragos[o]
    this.avisar(VOLTOU[o], 'ajudante')
    if (o === 'renas') for (const g of this.tokens) this.tirarDisfarce(g)
    for (const t of this.tokens) t.itens = t.itens.filter((f) => FERRAMENTAS[f].para !== o)
    // Quem acabou de consertar não pode cair no sono na hora.
    for (const t of this.tokens) t.ancora = { x: t.x, y: t.y, desde: this.agora }
  }

  /** As renas saem do estábulo a pé, cada uma para um canto. */
  private fugir(): Item[] {
    const livres = ESCONDERIJOS.filter((p) => distancia(p, OBJETIVOS.renas) > 260)
    return BAIAS.map((b) => {
      const fim = livres.splice(Math.floor(this.sorteio() * livres.length), 1)[0], de = { x: b.x, y: b.y - 55 }
      return { ...de, rota: caminho(de, fim), com: null, ok: false, pausa: 0 }
    })
  }

  private moverToken(t: Token, dt: number) {
    if (!this.livreParaAndar(t)) { t.rota = []; t.dir = null; return }
    const passo = (this.velocidade(t) * dt) / 1000
    if (t.dir) {
      const n = passo / (Math.hypot(t.dir[0], t.dir[1]) || 1)
      if (livre(t.x + t.dir[0] * n, t.y)) t.x += t.dir[0] * n
      if (livre(t.x, t.y + t.dir[1] * n)) t.y += t.dir[1] * n
    } else seguirRota(t, passo)
  }
  private moverItens(dt: number) {
    for (const rena of this.soltos.renas ?? []) {
      if (rena.ok) continue
      const dono = rena.com ? this.token(rena.com) : this.comFeno(rena)
      if (dono) this.irAtras(rena, dono)
      // Um pouco mais rápida que o dono, para não ficar para trás nas curvas.
      seguirRota(rena, ((rena.com ? VELOCIDADE.ajudante * 1.2 : dono ? VELOCIDADE.renaComFome : VELOCIDADE.rena) * dt) / 1000)
    }
  }
  /** Ajudante com feno que esta rena solta está vendo: o mais perto. */
  private comFeno(r: Item) {
    return this.tokens.filter((a) => a.papel === 'ajudante' && !a.fora && !a.leva && a.itens.includes('feno') && enxerga(a, r, CHEIRO))
      .sort((a, b) => distancia(a, r) - distancia(b, r))[0]
  }
  /** Vai até perto do token pelo caminho livre, nunca por dentro da parede. */
  private irAtras(r: Item, t: Token) {
    if (distancia(r, t) <= JUNTO) { r.rota = []; return }
    const fim = r.rota[r.rota.length - 1]
    if (!fim || distancia(fim, t) > 14) r.rota = caminho(r, t)
  }

  /** Avança a partida até `ate`, em passos curtos. */
  avancar(ate: number) { while (this.agora < ate && !this.vencedor) this.passo(Math.min(ate, this.agora + 50)) }

  passo(agora: number) {
    const dt = agora - this.agora
    this.agora = agora
    if (this.vencedor || agora < 0) return
    if (agora >= this.fim) { this.vencedor = 'ajudante'; return }
    for (const o of LISTA_OBJETIVOS) {
      const em = this.estragos[o]
      if (em !== undefined && agora >= em && agora - dt < em) this.avisar(ESTRAGOU[o], 'grinch')
    }
    for (const t of this.tokens) {
      if (t.forca && !this.agarrado(t)) t.forca = 0
      if (t.fora && agora >= t.fora.ate) {
        if (t.fora.tipo === 'preso') this.avisar(`${t.nome} fugiu da prisão!`, 'grinch')
        this.levantar(t)
      }
      if (t.toca !== null && agora >= t.tocaAte) this.sairDaToca(t)
      if (t.disfarceAte && agora >= t.disfarceAte) { t.disfarceAte = 0; t.disfarceLivre = agora + TEMPOS.esperaDisfarce }
      if (t.fora) continue
      this.moverToken(t, dt)
      const pisada = t.papel === 'ajudante' && agora >= t.imuneAte ? this.armadilhas.findIndex((a) => distancia(a, t) <= PISOU) : -1
      if (pisada >= 0) {
        this.armadilhas = this.armadilhas.filter((_, i) => i !== pisada)
        this.derrubar(t, { tipo: 'armadilha', ate: agora + TEMPOS.armadilha })
        this.avisar(`${t.nome} caiu numa armadilha!`, 'grinch')
        continue
      }
      const item = this.itemLevado(t)
      if (item && distancia(t, OBJETIVOS.renas) <= OBJETIVOS.renas.raio) {
        item.ok = true; item.com = null; t.leva = null
        t.itens = t.itens.filter((f) => f !== 'feno') // ela comeu
        if (this.renasSoltas()) this.avisar('Uma rena voltou. Falta 1!', 'ajudante')
        else { delete this.soltos.renas; this.arrumar('renas') }
      }
      const canal = t.canal
      if (canal) {
        // Alvo saiu de perto, alguém resolveu antes ou faltou colega: a ação para.
        if (!this.acoes(t.id, FOLGA_REDE).some((a) => a.tipo === canal.tipo && a.alvo === canal.alvo && !a.motivo)) t.canal = null
        else if (agora - canal.inicio >= canal.duracao) { t.canal = null; this.concluir(t, canal); if (this.vencedor) return }
      }
      if (!this.guardando(t) || distancia(t, t.ancora) > FOLGA_SONO) t.ancora = { x: t.x, y: t.y, desde: agora }
      else if (agora - t.ancora.desde >= TEMPOS.sono) {
        this.derrubar(t, { tipo: 'cochilo', ate: agora + TEMPOS.cochilo })
        this.avisar(`${t.nome} cochilou de tanto vigiar.`, 'grinch')
      }
    }
    this.moverItens(dt)
    // Rena solta que chegou descansa um pouco e vai para outro canto.
    for (const r of this.soltos.renas ?? []) if (!r.ok && !r.com && !r.rota.length && !this.comFeno(r)) {
      if (!r.pausa) r.pausa = agora + 1500 + this.sorteio() * 3000
      else if (agora >= r.pausa) { r.pausa = 0; r.rota = caminho(r, ESCONDERIJOS[Math.floor(this.sorteio() * ESCONDERIJOS.length)]) }
    }
  }

  /** Sininho: 0 a 1 conforme o Grinch solto mais próximo. Escondido ou disfarçado não conta. */
  perigo(t: Token) {
    if (t.papel !== 'ajudante') return 0
    const d = Math.min(...this.tokens.filter((g) => g.papel === 'grinch' && !g.fora && g.toca === null && !this.disfarcado(g)).map((g) => distancia(g, t)))
    return d > ALCANCE.sininho ? 0 : 1 - d / ALCANCE.sininho
  }

  // ---- Rede ----

  retrato(): Estado {
    const { agora, estragos, soltos, tocas, armadilhas, apagao, luzLivre, vencedor, avisos, n } = this
    const tokens = this.tokens.map((t) => {
      const corpo: Partial<Token> = { ...t, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10 }
      delete corpo.nome; delete corpo.foto; delete corpo.papel; delete corpo.controle; delete corpo.ex; delete corpo.ey
      return corpo as Corpo
    })
    return { agora, tokens, estragos, soltos, tocas, armadilhas, apagao, luzLivre, vencedor, avisos, n }
  }

  /** Troca tudo pelo retrato (o mestre reabriu a página). */
  restaurar(e: Estado) {
    const { tokens, agora, ...resto } = structuredClone(e)
    Object.assign(this, resto)
    if (!Array.isArray(this.apagao)) this.apagao = [] // partida salva antes da 5.4
    this.agora = agora
    for (const c of tokens) { const t = this.token(c.id); if (t) Object.assign(t, c, { dir: null }) }
  }

  /** Retrato do mestre num espelho. `meu` é o personagem deste aparelho: enquanto anda,
   *  vale a posição daqui, senão ele seria puxado para trás a cada mensagem. */
  receber(e: Estado, meu: string | null, minhaSeq = 0) {
    const antes = new Map(this.tokens.map((t) => [t.id, { x: t.x, y: t.y, rota: t.rota, dir: t.dir }]))
    const itens = this.soltos
    // O relógio daqui já corre sozinho: só acerta se fugiu.
    const agora = Math.abs(this.agora - e.agora) > 250 ? e.agora : this.agora
    this.restaurar({ ...e, agora })
    for (const c of e.tokens) {
      const t = this.token(c.id), a = antes.get(c.id)
      if (!t || !a) continue
      t.dir = c.dir
      const d = distancia(t, a)
      if (c.id === meu && d < 140 && livre(a.x, a.y) && this.livreParaAndar(t) && !t.canal && (c.seq < minhaSeq || a.rota.length > 0 || a.dir)) {
        t.x = a.x; t.y = a.y; t.rota = a.rota; t.dir = a.dir; t.ex = t.ey = 0
      } else this.suavizar(t, a)
    }
    this.soltos.renas?.forEach((item, i) => { const a = itens.renas?.[i]; if (a) this.suavizar(item, a) })
  }
  /** Diferença pequena some aos poucos; grande (alçapão) ou com parede no meio vai direto. */
  private suavizar(t: Andante, a: Ponto) {
    const ex = t.x - a.x, ey = t.y - a.y
    const longe = Math.hypot(ex, ey)
    if (longe > 140 || (longe > 20 && !retaLivre(a, t))) { t.ex = t.ey = 0; return }
    t.x = a.x; t.y = a.y; t.ex = ex; t.ey = ey
  }

  /** Entre dois retratos, só continua os movimentos. Nenhuma regra é decidida aqui. */
  espelhar(dt: number) {
    if (this.vencedor) return
    this.agora += dt
    const f = 1 - Math.exp(-dt / 120)
    const ajustar = (a: Andante) => { if (a.ex || a.ey) { const x = (a.ex ?? 0) * f, y = (a.ey ?? 0) * f; a.x += x; a.y += y; a.ex! -= x; a.ey! -= y } }
    for (const t of this.tokens) { if (!t.fora) this.moverToken(t, Math.min(dt, 100)); ajustar(t) }
    this.moverItens(Math.min(dt, 100))
    for (const r of this.soltos.renas ?? []) {
      ajustar(r)
      // A correção não pode passar por dentro da parede: assume logo o lugar certo.
      if ((r.ex || r.ey) && !livre(r.x, r.y)) { r.x += r.ex ?? 0; r.y += r.ey ?? 0; r.ex = r.ey = 0 }
    }
  }
}
