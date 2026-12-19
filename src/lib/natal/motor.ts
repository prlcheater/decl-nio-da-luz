// Regras e movimento do Declínio do Natal. Sem DOM e sem banco.
// O aparelho do mestre roda a partida de verdade (`passo`). Os outros guardam um espelho
// dela: recebem retratos (`receber`) e só continuam os movimentos entre um e outro
// (`espelhar`). Tempos em milissegundos, no relógio da própria partida: 0 é o início.
import {
  BAIAS, DISJUNTOR, ESCONDERIJOS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_OBJETIVOS, NOME_ALA, OBJETIVOS, PASSAGENS, TOCAS,
  alaEm, caminho, distancia, enxerga, livre, salaEm, type Ala, type Objetivo, type Ponto,
} from './mapa'

export type Papel = 'grinch' | 'ajudante'
export type Solto = 'renas' | 'presentes'
export interface Jogador { id: string; nome: string; foto: string | null; papel: Papel; controle?: string | null }
export interface Config { minutos: number }
export type TipoAcao = 'sabotar' | 'consertar' | 'resgatar' | 'religar' | 'desmaiar' | 'acordar' | 'prender' | 'soltar'
  | 'esconder' | 'sair' | 'passagem' | 'disfarce'
export interface Acao { tipo: TipoAcao; alvo: string; rotulo: string; duracao: number; motivo?: string }
export interface Aviso { n: number; texto: string; lado: Papel }
export interface Fora { tipo: 'desmaiado' | 'cochilo' | 'preso'; ate: number }
interface Andante extends Ponto { rota: Ponto[]; ex?: number; ey?: number }
/** Rena ou presente fora do lugar. `com`: quem está levando; `ok`: já voltou. */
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
  soltos: Partial<Record<Solto, Item[]>>
  tocas: Record<number, number>
  apagao: Ala | null
  luzLivre: number
  vencedor: Papel | null
  avisos: Aviso[]
  n: number
}
export type Ordem = { q: string; s?: number; x?: number; y?: number } & (
  | { t: 'ir'; para: Ponto } | { t: 'dir'; dir: [number, number] | null } | { t: 'fazer'; tipo: TipoAcao; alvo: string } | { t: 'luz'; ala: Ala })

export const TEMPOS = {
  contagem: 5000, sabotar: 6000, consertar: 8000, resgatar: 1500, religar: 3000, acordar: 4000, prender: 3000, soltar: 4000,
  desmaio: 20000, esperaDesmaiar: 35000, imune: 8000, preso: 30000, esperaLuz: 25000, alerta: 5000,
  toca: 20000, descansoToca: 20000, disfarce: 15000, esperaDisfarce: 20000, sono: 15000, cochilo: 5000,
}
// Os Grinches são poucos: andam cerca de 10% mais rápido.
const VELOCIDADE = { grinch: 176, ajudante: 160, rena: 88 }
const PERTO = 62
/** Tolerância de distância nas ordens da rede: a posição chega arredondada e com atraso. */
const FOLGA_REDE = 8
/** Andar menos que isto não conta como circular. */
const FOLGA_SONO = 90
export const ALCANCE = { grinch: 430, ajudante: 232, escuro: 95, sininho: 130, balanco: 75 }

const SABOTAR: Record<Objetivo, string> = {
  ceia: 'Queimar o peru', aquecedor: 'Desligar o aquecedor', estrela: 'Roubar a estrela', renas: 'Soltar as renas', presentes: 'Sumir com os presentes',
}
const CONSERTAR: Partial<Record<Objetivo, string>> = { ceia: 'Assar outro peru', aquecedor: 'Religar o aquecedor', estrela: 'Pôr a estrela reserva' }
const ESTRAGOU: Record<Objetivo, string> = {
  ceia: 'Que cheiro é esse? O peru virou carvão!', aquecedor: 'Desligaram o aquecedor! Que frio!', estrela: 'Roubaram a estrela da árvore!',
  renas: 'As renas fugiram do estábulo!', presentes: 'O saco do Noel está vazio!',
}
const VOLTOU: Record<Objetivo, string> = {
  ceia: 'Saiu outro peru do forno!', aquecedor: 'O aquecedor voltou. Ufa!', estrela: 'A árvore tem estrela de novo!',
  renas: 'Todas as renas em casa!', presentes: 'O saco está cheio de novo!',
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
  apagao: Ala | null = null
  luzLivre = 0
  vencedor: Papel | null = null
  avisos: Aviso[] = []
  readonly fim: number
  /** Quantos ajudantes um conserto ou uma prisão exige. */
  readonly dupla: number
  private n = 0

  constructor(jogadores: Jogador[], config: Config, inicio = -TEMPOS.contagem, private sorteio = Math.random) {
    const ordem = { grinch: 0, ajudante: 0 }
    this.agora = inicio
    this.tokens = jogadores.map((j) => {
      const lugares = j.papel === 'grinch' ? INICIO_GRINCHES : INICIO_AJUDANTES
      const lugar = lugares[ordem[j.papel]++ % lugares.length]
      return {
        ...j, ...lugar, rota: [], dir: null, fora: null, imuneAte: 0, esperaAte: 0, toca: null, tocaAte: 0, disfarceAte: 0, disfarceLivre: 0,
        leva: null, canal: null, ancora: { ...lugar, desde: 0 }, seq: 0,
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
    else this.apagar(t.id, o.ala)
  }

  /** Toque no mapa: vai até lá pelo caminho livre. */
  mandar(id: string, destino: Ponto) {
    const t = this.token(id)
    if (!t || !this.livreParaAndar(t)) return
    t.canal = null; t.dir = null
    t.rota = caminho(t, destino)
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

  /** Este token vê aquele ponto agora? No escuro, o ajudante só enxerga de perto. */
  ve(t: Token, p: Ponto) {
    const escuro = t.papel === 'ajudante' && this.apagao !== null && (alaEm(p) === this.apagao || alaEm(t) === this.apagao)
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
      for (const a of this.tokens) if (a !== t && a.papel === 'grinch' && a.fora && perto(a)) por('soltar', a.id, `Soltar ${a.nome}`, TEMPOS.soltar)
      for (const o of LISTA_OBJETIVOS) if (this.estragos[o] === undefined && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio + folga) por('sabotar', o, SABOTAR[o], TEMPOS.sabotar)
      PASSAGENS.forEach((par, i) => par.forEach((p, lado) => { if (perto(p, 40)) por('passagem', `${i}:${1 - lado}`, 'Entrar no alçapão', 0, seguro) }))
      TOCAS.forEach((p, i) => {
        if (distancia(t, p) <= p.raio + folga) por('esconder', i, `Esconder: ${p.nome}`, 0, visto ?? (this.tokens.some((x) => x.toca === i) ? 'ocupado' : faltam(this.tocas[i] ?? 0)))
      })
      if (this.renasSoltas() && !this.disfarcado(t)) por('disfarce', '', 'Virar rena', 0, visto ?? faltam(t.disfarceLivre))
    } else {
      for (const a of this.tokens) if (a.papel === 'grinch' && !a.fora && a.toca === null && !this.disfarcado(a) && perto(a)) {
        por('prender', a.id, `Prender ${a.nome}`, TEMPOS.prender, this.juntos(a, PERTO + 10 + folga) < this.dupla ? 'falta um colega' : faltam(a.imuneAte))
      }
      for (const a of this.tokens) if (a !== t && a.papel === 'ajudante' && a.fora?.tipo === 'desmaiado' && perto(a)) por('acordar', a.id, `Acordar ${a.nome}`, TEMPOS.acordar)
      for (const o of LISTA_OBJETIVOS) {
        const rotulo = CONSERTAR[o]
        if (rotulo && this.estragos[o] !== undefined && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio + folga) {
          por('consertar', o, rotulo, TEMPOS.consertar, this.juntos(OBJETIVOS[o], OBJETIVOS[o].raio + folga) < this.dupla ? 'falta um colega' : undefined)
        }
      }
      if (!t.leva) {
        for (const s of ['renas', 'presentes'] as const) this.soltos[s]?.forEach((e, i) => {
          if (!e.ok && !e.com && perto(e, 55)) por('resgatar', `${s}:${i}`, s === 'renas' ? 'Levar a rena' : 'Pegar o presente', TEMPOS.resgatar)
        })
        // Parece uma rena como as outras, até alguém tentar levar.
        for (const a of this.tokens) if (a.papel === 'grinch' && !a.fora && this.disfarcado(a) && perto(a, 55)) por('resgatar', `falsa:${a.id}`, 'Levar a rena', TEMPOS.resgatar)
      }
      if (this.apagao && distancia(t, DISJUNTOR) <= DISJUNTOR.raio + folga) por('religar', '', 'Religar a luz', TEMPOS.religar)
    }
    return lista
  }

  private juntos(p: Ponto, raio: number) {
    return this.tokens.filter((a) => a.papel === 'ajudante' && !a.fora && distancia(a, p) <= raio && enxerga(a, p, raio)).length
  }

  fazer(id: string, tipo: TipoAcao, alvo: string, folga = 0) {
    const t = this.token(id), acao = this.acoes(id, folga).find((a) => a.tipo === tipo && a.alvo === alvo)
    if (!t || !acao || acao.motivo) return
    t.rota = []; t.dir = null
    if (t.papel === 'grinch' && tipo !== 'disfarce') this.tirarDisfarce(t)
    if (acao.duracao) t.canal = { ...acao, inicio: this.agora }
    else this.concluir(t, acao)
  }

  /** Corta a luz de uma ala, de qualquer lugar. */
  apagar(id: string, ala: Ala) {
    const t = this.token(id)
    if (!t || t.papel !== 'grinch' || !this.ativo(t) || this.apagao || this.agora < this.luzLivre) return
    this.apagao = ala
    this.avisar(`Apagaram a luz: ${NOME_ALA[ala]}!`, 'grinch')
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
    t.fora = fora; t.rota = []; t.dir = null; t.canal = null
    this.sairDaToca(t); this.tirarDisfarce(t)
    const item = this.itemLevado(t)
    if (item) { item.com = null; item.x = t.x; item.y = t.y; item.rota = []; item.pausa = this.agora + 2000 }
    t.leva = null
  }
  private itemLevado(t: Token) {
    if (!t.leva) return undefined
    const [s, i] = t.leva.split(':') as [Solto, string]
    return this.soltos[s]?.[Number(i)]
  }

  private concluir(t: Token, { tipo, alvo }: Acao) {
    const outro = this.token(alvo)
    if (tipo === 'sabotar') {
      const o = alvo as Objetivo
      this.estragos[o] = this.agora + TEMPOS.alerta
      if (o === 'renas' || o === 'presentes') this.soltos[o] = this.espalhar(o)
      if (this.quantosEstragos() === LISTA_OBJETIVOS.length) { this.avisar(ESTRAGOU[o], 'grinch'); this.vencedor = 'grinch' }
    } else if (tipo === 'consertar') {
      this.arrumar(alvo as Objetivo)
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
      this.apagao = null; this.luzLivre = this.agora + TEMPOS.esperaLuz
      this.avisar('A luz voltou!', 'ajudante')
    } else if (tipo === 'desmaiar' && outro) {
      this.derrubar(outro, { tipo: 'desmaiado', ate: this.agora + TEMPOS.desmaio })
      t.esperaAte = this.agora + TEMPOS.esperaDesmaiar
      this.avisar(`${outro.nome} foi tirar uma soneca.`, 'grinch')
    } else if (tipo === 'acordar' && outro) {
      this.levantar(outro)
      this.avisar(`${outro.nome} acordou!`, 'ajudante')
    } else if (tipo === 'prender' && outro) {
      this.derrubar(outro, { tipo: 'preso', ate: this.agora + TEMPOS.preso })
      this.avisar(`${outro.nome} foi embrulhado para presente!`, 'ajudante')
      if (this.tokens.every((x) => x.papel !== 'grinch' || x.fora)) this.vencedor = 'ajudante'
    } else if (tipo === 'soltar' && outro) {
      this.levantar(outro)
      this.avisar(`${outro.nome} rasgou o embrulho e fugiu!`, 'grinch')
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

  private levantar(t: Token) { t.fora = null; t.imuneAte = this.agora + TEMPOS.imune; t.ancora = { x: t.x, y: t.y, desde: this.agora } }

  private arrumar(o: Objetivo) {
    delete this.estragos[o]
    this.avisar(VOLTOU[o], 'ajudante')
    if (o === 'renas') for (const g of this.tokens) this.tirarDisfarce(g)
    // Quem acabou de consertar não pode cair no sono na hora.
    for (const t of this.tokens) t.ancora = { x: t.x, y: t.y, desde: this.agora }
  }

  /** Três itens em lugares diferentes. As renas saem do estábulo a pé; os presentes já somem longe. */
  private espalhar(s: Solto): Item[] {
    const livres = ESCONDERIJOS.filter((p) => distancia(p, OBJETIVOS[s]) > 260)
    return [0, 1, 2].map((i) => {
      const fim = livres.splice(Math.floor(this.sorteio() * livres.length), 1)[0]
      const de = s === 'renas' ? { x: BAIAS[i].x, y: BAIAS[i].y - 55 } : fim
      return { x: de.x, y: de.y, rota: s === 'renas' ? caminho(de, fim) : [], com: null, ok: false, pausa: 0 }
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
    for (const s of ['renas', 'presentes'] as const) for (const item of this.soltos[s] ?? []) {
      if (item.ok) continue
      const dono = item.com ? this.token(item.com) : null
      if (dono) {
        // Vai atrás de quem leva, a um passo de distância.
        const d = distancia(item, dono)
        if (d > 30) { const f = (d - 30) / d; item.x += (dono.x - item.x) * f; item.y += (dono.y - item.y) * f }
      } else if (s === 'renas') seguirRota(item, (VELOCIDADE.rena * dt) / 1000)
    }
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
      if (t.fora && agora >= t.fora.ate) {
        if (t.fora.tipo === 'preso') this.avisar(`${t.nome} escapou do embrulho!`, 'grinch')
        this.levantar(t)
      }
      if (t.toca !== null && agora >= t.tocaAte) this.sairDaToca(t)
      if (t.disfarceAte && agora >= t.disfarceAte) { t.disfarceAte = 0; t.disfarceLivre = agora + TEMPOS.esperaDisfarce }
      if (t.fora) continue
      this.moverToken(t, dt)
      const item = this.itemLevado(t)
      if (item && t.leva) {
        const [s] = t.leva.split(':') as [Solto]
        if (distancia(t, OBJETIVOS[s]) <= OBJETIVOS[s].raio) {
          item.ok = true; item.com = null; t.leva = null
          const faltam = this.soltos[s]!.filter((e) => !e.ok).length
          if (faltam) this.avisar(`${s === 'renas' ? 'Uma rena voltou' : 'Um presente voltou'}. ${faltam === 1 ? 'Falta 1' : `Faltam ${faltam}`}!`, 'ajudante')
          else { delete this.soltos[s]; this.arrumar(s) }
        }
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
    for (const r of this.soltos.renas ?? []) if (!r.ok && !r.com && !r.rota.length) {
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
    const { agora, estragos, soltos, tocas, apagao, luzLivre, vencedor, avisos, n } = this
    const tokens = this.tokens.map((t) => {
      const corpo: Partial<Token> = { ...t, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10 }
      delete corpo.nome; delete corpo.foto; delete corpo.papel; delete corpo.controle; delete corpo.ex; delete corpo.ey
      return corpo as Corpo
    })
    return { agora, tokens, estragos, soltos, tocas, apagao, luzLivre, vencedor, avisos, n }
  }

  /** Troca tudo pelo retrato (o mestre reabriu a página). */
  restaurar(e: Estado) {
    const { tokens, agora, ...resto } = structuredClone(e)
    Object.assign(this, resto)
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
      if (c.id === meu && d < 140 && this.livreParaAndar(t) && !t.canal && (c.seq < minhaSeq || a.rota.length > 0 || a.dir)) {
        t.x = a.x; t.y = a.y; t.rota = a.rota; t.dir = a.dir; t.ex = t.ey = 0
      } else this.suavizar(t, a)
    }
    for (const s of ['renas', 'presentes'] as const) this.soltos[s]?.forEach((item, i) => { const a = itens[s]?.[i]; if (a) this.suavizar(item, a) })
  }
  /** Diferença pequena some aos poucos; grande (alçapão) vai direto. */
  private suavizar(t: Andante, a: Ponto) {
    const ex = t.x - a.x, ey = t.y - a.y
    if (Math.hypot(ex, ey) > 140) { t.ex = t.ey = 0; return }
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
    for (const s of ['renas', 'presentes'] as const) this.soltos[s]?.forEach((i) => { if (!i.com) ajustar(i) })
  }
}
