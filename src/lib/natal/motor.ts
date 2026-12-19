// Regras e movimento do Declínio do Natal. Sem DOM e sem banco: a partida inteira roda
// aqui, e a tela só desenha. Tempos em milissegundos.
import {
  ARMARIOS, DISJUNTOR, ESCONDERIJOS, INICIO_AJUDANTES, INICIO_GRINCHES, LISTA_OBJETIVOS, NOME_ALA, OBJETIVOS, PASSAGENS,
  alaEm, caminho, distancia, enxerga, livre, type Ala, type Objetivo, type Ponto,
} from './mapa'

export type Papel = 'grinch' | 'ajudante'
export type Solto = 'renas' | 'presentes'
export interface Jogador { id: string; nome: string; foto: string | null; papel: Papel }
export interface Config { minutos: number; prender: 1 | 2; meta: number }
export type TipoAcao = 'sabotar' | 'consertar' | 'resgatar' | 'apagar' | 'religar' | 'desmaiar' | 'acordar' | 'prender' | 'soltar'
  | 'esconder' | 'sair' | 'revistar' | 'passagem'
export interface Acao { tipo: TipoAcao; alvo: string; rotulo: string; duracao: number; motivo?: string }
export interface Aviso { n: number; texto: string; lado: Papel }
export interface Token extends Jogador, Ponto {
  rota: Ponto[]
  fora: { tipo: 'desmaiado'; ate: number } | { tipo: 'preso' } | null
  imuneAte: number
  esperaAte: number
  armario: number | null
  canal: (Acao & { inicio: number }) | null
}

export const TEMPOS = {
  sabotar: 6000, consertar: 8000, resgatar: 1500, religar: 3000, acordar: 4000, prender: 3000, soltar: 4000, revistar: 1500,
  desmaio: 25000, esperaDesmaiar: 30000, imune: 8000, esperaLuz: 25000,
}
// Os Grinches são poucos: andam cerca de 10% mais rápido.
const VELOCIDADE = { grinch: 176, ajudante: 160 }
const PERTO = 62
export const ALCANCE = { grinch: 430, ajudante: 310, escuro: 95 }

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

export class Partida {
  tokens: Token[]
  estragos = new Set<Objetivo>()
  /** Esconderijo (índice) de cada rena ou presente; null = já recuperado. */
  soltos: Partial<Record<Solto, (number | null)[]>> = {}
  apagao: Ala | null = null
  luzLivre = 0
  vencedor: Papel | null = null
  avisos: Aviso[] = []
  fim: number
  private contador = 0

  constructor(jogadores: Jogador[], readonly config: Config, public agora: number, private sorteio = Math.random) {
    const ordem = { grinch: 0, ajudante: 0 }
    this.tokens = jogadores.map((j) => {
      const lugares = j.papel === 'grinch' ? INICIO_GRINCHES : INICIO_AJUDANTES
      return { ...j, ...lugares[ordem[j.papel]++ % lugares.length], rota: [], fora: null, imuneAte: 0, esperaAte: 0, armario: null, canal: null }
    })
    this.fim = agora + config.minutos * 60000
  }

  token(id: string) { return this.tokens.find((t) => t.id === id) }
  ativo(t: Token) { return !t.fora && !this.vencedor }
  /** Sendo preso agora: não anda nem foge, mas ainda pode apagar quem segura. */
  agarrado(t: Token) { return this.tokens.some((a) => a.canal?.tipo === 'prender' && a.canal.alvo === t.id) }
  frio() { return this.estragos.has('aquecedor') }

  private avisar(texto: string, lado: Papel) { this.avisos = [...this.avisos.slice(-2), { n: ++this.contador, texto, lado }] }

  /** Toque no mapa: vai até lá pelo caminho livre. */
  mandar(id: string, destino: Ponto) {
    const t = this.token(id)
    if (!t || !this.ativo(t) || t.armario !== null || this.agarrado(t)) return
    t.canal = null
    t.rota = caminho(t, destino)
  }

  /** Teclado: anda na direção e desliza na parede. */
  empurrar(id: string, dx: number, dy: number, dt: number) {
    const t = this.token(id)
    if (!t || !this.ativo(t) || t.armario !== null || (!dx && !dy) || this.agarrado(t)) return
    t.canal = null; t.rota = []
    const passo = (this.velocidade(t) * Math.min(dt, 50)) / 1000 / Math.hypot(dx, dy)
    if (livre(t.x + dx * passo, t.y)) t.x += dx * passo
    if (livre(t.x, t.y + dy * passo)) t.y += dy * passo
  }

  velocidade(t: Token) { return VELOCIDADE[t.papel] * (t.papel === 'ajudante' && this.frio() ? 0.85 : 1) }

  /** Este token vê aquele ponto agora? No escuro, o ajudante só enxerga de perto. */
  ve(t: Token, p: Ponto) {
    const escuro = t.papel === 'ajudante' && this.apagao !== null && (alaEm(p) === this.apagao || alaEm(t) === this.apagao)
    return enxerga(t, p, escuro ? ALCANCE.escuro : ALCANCE[t.papel])
  }

  /** Tudo o que o token pode fazer onde está. `motivo` = existe, mas ainda não dá. */
  acoes(id: string): Acao[] {
    const t = this.token(id)
    if (!t || !this.ativo(t)) return []
    const lista: Acao[] = []
    const por = (tipo: TipoAcao, alvo: string | number, rotulo: string, duracao = 0, motivo?: string) =>
      lista.push({ tipo, alvo: String(alvo), rotulo, duracao, motivo })
    if (t.armario !== null) { por('sair', '', 'Sair do armário'); return lista }
    const perto = (p: Ponto, raio = PERTO) => distancia(t, p) <= raio && enxerga(t, p, raio)

    const seguro = this.agarrado(t) ? 'seguraram você' : undefined
    if (t.papel === 'grinch') {
      for (const a of this.tokens) if (a.papel === 'ajudante' && !a.fora && perto(a)) {
        const falta = Math.max(t.esperaAte, a.imuneAte) - this.agora
        por('desmaiar', a.id, `Apagar ${a.nome}`, 0, falta > 0 ? `${Math.ceil(falta / 1000)} s` : undefined)
      }
      for (const a of this.tokens) if (a !== t && a.papel === 'grinch' && a.fora && perto(a)) por('soltar', a.id, `Soltar ${a.nome}`, TEMPOS.soltar)
      for (const o of LISTA_OBJETIVOS) if (!this.estragos.has(o) && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio) por('sabotar', o, SABOTAR[o], TEMPOS.sabotar)
      PASSAGENS.forEach((par, i) => par.forEach((p, lado) => { if (perto(p, 40)) por('passagem', `${i}:${1 - lado}`, 'Entrar no alçapão', 0, seguro) }))
      ARMARIOS.forEach((p, i) => {
        if (distancia(t, p) <= 48) por('esconder', i, 'Esconder no armário', 0, seguro ?? (this.tokens.some((x) => x.armario === i) ? 'ocupado' : undefined))
      })
    } else {
      for (const a of this.tokens) if (a.papel === 'grinch' && !a.fora && a.armario === null && perto(a)) {
        por('prender', a.id, `Prender ${a.nome}`, TEMPOS.prender, this.cercando(a) < this.config.prender ? 'falta um colega' : undefined)
      }
      for (const a of this.tokens) if (a !== t && a.papel === 'ajudante' && a.fora && perto(a)) por('acordar', a.id, `Acordar ${a.nome}`, TEMPOS.acordar)
      for (const o of LISTA_OBJETIVOS) {
        const rotulo = CONSERTAR[o]
        if (rotulo && this.estragos.has(o) && distancia(t, OBJETIVOS[o]) <= OBJETIVOS[o].raio) por('consertar', o, rotulo, TEMPOS.consertar)
      }
      for (const s of ['renas', 'presentes'] as const) this.soltos[s]?.forEach((e, i) => {
        if (e !== null && perto(ESCONDERIJOS[e], 50)) por('resgatar', `${s}:${i}`, s === 'renas' ? 'Levar a rena' : 'Pegar o presente', TEMPOS.resgatar)
      })
      if (this.apagao && distancia(t, DISJUNTOR) <= DISJUNTOR.raio) por('religar', '', 'Religar a luz', TEMPOS.religar)
      ARMARIOS.forEach((p, i) => { if (distancia(t, p) <= 48) por('revistar', i, 'Revistar o armário', TEMPOS.revistar) })
    }
    return lista
  }

  private cercando(grinch: Token) {
    return this.tokens.filter((a) => a.papel === 'ajudante' && !a.fora && distancia(a, grinch) <= PERTO + 10 && enxerga(a, grinch, PERTO + 10)).length
  }

  fazer(id: string, tipo: TipoAcao, alvo: string) {
    const t = this.token(id), acao = this.acoes(id).find((a) => a.tipo === tipo && a.alvo === alvo)
    if (!t || !acao || acao.motivo) return
    t.rota = []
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

  private concluir(t: Token, { tipo, alvo }: Acao) {
    const outro = this.token(alvo)
    if (tipo === 'sabotar') {
      const o = alvo as Objetivo
      this.estragos.add(o)
      if (o === 'renas' || o === 'presentes') this.soltos[o] = this.sortear(3)
      this.avisar(ESTRAGOU[o], 'grinch')
      if (this.estragos.size >= this.config.meta) this.vencedor = 'grinch'
    } else if (tipo === 'consertar') {
      this.arrumar(alvo as Objetivo)
    } else if (tipo === 'resgatar') {
      const [s, i] = alvo.split(':') as [Solto, string], lista = this.soltos[s]!
      lista[Number(i)] = null
      const faltam = lista.filter((e) => e !== null).length
      if (faltam) this.avisar(`${s === 'renas' ? 'Uma rena voltou' : 'Um presente voltou'}. ${faltam === 1 ? 'Falta 1' : `Faltam ${faltam}`}!`, 'ajudante')
      else { delete this.soltos[s]; this.arrumar(s) }
    } else if (tipo === 'religar') {
      this.apagao = null; this.luzLivre = this.agora + TEMPOS.esperaLuz
      this.avisar('A luz voltou!', 'ajudante')
    } else if (tipo === 'desmaiar' && outro) {
      outro.fora = { tipo: 'desmaiado', ate: this.agora + TEMPOS.desmaio }
      outro.rota = []; outro.canal = null
      t.esperaAte = this.agora + TEMPOS.esperaDesmaiar
      this.avisar(`${outro.nome} foi tirar uma soneca.`, 'grinch')
    } else if (tipo === 'acordar' && outro) {
      outro.fora = null; outro.imuneAte = this.agora + TEMPOS.imune
      this.avisar(`${outro.nome} acordou!`, 'ajudante')
    } else if (tipo === 'prender' && outro) {
      outro.fora = { tipo: 'preso' }; outro.canal = null
      this.avisar(`${outro.nome} foi embrulhado para presente!`, 'ajudante')
      if (this.tokens.every((x) => x.papel !== 'grinch' || x.fora)) this.vencedor = 'ajudante'
    } else if (tipo === 'soltar' && outro) {
      outro.fora = null
      this.avisar(`${outro.nome} rasgou o embrulho e fugiu!`, 'grinch')
    } else if (tipo === 'esconder') {
      t.armario = Number(alvo)
    } else if (tipo === 'sair') {
      t.armario = null
    } else if (tipo === 'revistar') {
      const achado = this.tokens.find((x) => x.armario === Number(alvo))
      if (achado) achado.armario = null
      this.avisar(achado ? `${achado.nome} estava no armário!` : 'Só tem casaco aqui.', 'ajudante')
    } else if (tipo === 'passagem') {
      const [par, lado] = alvo.split(':').map(Number)
      t.x = PASSAGENS[par][lado].x; t.y = PASSAGENS[par][lado].y
    }
  }

  private arrumar(o: Objetivo) { this.estragos.delete(o); this.avisar(VOLTOU[o], 'ajudante') }

  private sortear(quantos: number) {
    const usados = new Set(Object.values(this.soltos).flat())
    const livres = ESCONDERIJOS.map((_, i) => i).filter((i) => !usados.has(i))
    return Array.from({ length: quantos }, () => livres.splice(Math.floor(this.sorteio() * livres.length), 1)[0])
  }

  /** Avança a partida até `agora`. */
  passo(agora: number) {
    const dt = Math.min(agora - this.agora, 100)
    this.agora = agora
    if (this.vencedor) return
    if (agora >= this.fim) { this.vencedor = 'ajudante'; return }
    for (const t of this.tokens) {
      if (t.fora?.tipo === 'desmaiado' && agora >= t.fora.ate) { t.fora = null; t.imuneAte = agora + TEMPOS.imune }
      if (t.fora) continue
      if (this.agarrado(t)) t.rota = []
      let resta = (this.velocidade(t) * dt) / 1000
      while (resta > 0 && t.rota.length) {
        const p = t.rota[0], d = distancia(t, p)
        if (d <= resta) { t.x = p.x; t.y = p.y; t.rota.shift(); resta -= d }
        else { t.x += ((p.x - t.x) / d) * resta; t.y += ((p.y - t.y) / d) * resta; resta = 0 }
      }
      const canal = t.canal
      if (!canal) continue
      // Alvo saiu de perto, alguém resolveu antes ou faltou colega: a ação para.
      if (!this.acoes(t.id).some((a) => a.tipo === canal.tipo && a.alvo === canal.alvo && !a.motivo)) t.canal = null
      else if (agora - canal.inicio >= canal.duracao) { t.canal = null; this.concluir(t, canal); if (this.vencedor) return }
    }
  }

  /** Sininho: 0 a 1 conforme o Grinch solto mais próximo. */
  perigo(t: Token) {
    if (t.papel !== 'ajudante') return 0
    const d = Math.min(...this.tokens.filter((g) => g.papel === 'grinch' && !g.fora).map((g) => distancia(g, t)))
    return d > 230 ? 0 : 1 - d / 230
  }
}
