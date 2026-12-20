// Ligação do Declínio do Natal pelo Realtime. Um aparelho de mestre roda a partida e manda
// retratos; os outros (jogadores ou outras contas de mestre) só jogam nela.
// Quem joga manda ordens. São dois canais: no das ordens só o mestre escuta, e o
// jogador escreve nele por HTTP, para uma ordem não virar sete mensagens.
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Estado, Ordem, Partida } from './motor'

/** Intervalo mínimo entre retratos, e o máximo quando nada muda. */
const MINIMO = 200, BATIDA = 1000, SALVAR = 3000
/** Sem retrato por este tempo, o jogador vê que o mestre saiu. */
const SILENCIO = 4000

export interface Ligacao {
  ordenar(o: Ordem): void
  /** Avança a partida até este instante (performance.now). */
  quadro(agora: number): void
  /** Falta contato com o mestre? */
  esperando(): boolean
  /** Outro aparelho de mestre assumiu a partida. */
  substituida(): boolean
  conectados(): Set<string>
  fechar(): void
}

const NINGUEM = new Set<string>()

/** Cópia da partida no banco, com o aparelho que está rodando ela. */
export type Salvo = Estado & { dono?: string; desde?: number }

/** Identidade desta aba. Sobrevive a recarregar a página, mas não passa para outra aba. */
export function minhaAba(): string {
  const CHAVE = 'dl-natal-aba'
  try {
    const id = sessionStorage.getItem(CHAVE) ?? crypto.randomUUID()
    sessionStorage.setItem(CHAVE, id)
    return id
  } catch { return (semArmazenamento ??= crypto.randomUUID()) }
}
let semArmazenamento: string | undefined

/** Teste sozinho: nada sai do aparelho. */
export function ligarLocal(partida: Partida): Ligacao {
  let antes = performance.now()
  return {
    ordenar: (o) => partida.ordem(o),
    quadro: (agora) => { partida.avancar(partida.agora + Math.min(agora - antes, 250)); antes = agora },
    esperando: () => false, substituida: () => false, conectados: () => NINGUEM, fechar: () => {},
  }
}

/** `anterior`: marca de quem rodava a partida até agora; a nova é sempre maior, mesmo com relógios diferentes. */
export function ligarMestre(partida: Partida, jogoId: string, anterior = 0): Ligacao {
  const desde = Math.max(Date.now(), anterior + 1), dono = minhaAba()
  let antes = performance.now(), enviado = 0, salvo = 0, marca = '', sujo = true, perdeu = false, encerrou = false, ligado = false
  let online = NINGUEM
  const canal = supabase.channel('natal:' + jogoId, { config: { broadcast: { self: false }, presence: { key: 'mestre' } } })
  canal
    .on('broadcast', { event: 'e' }, ({ payload }) => { if ((payload as { desde: number }).desde > desde) perdeu = true })
    .on('presence', { event: 'sync' }, () => { online = new Set(Object.keys(canal.presenceState())) })
    .subscribe((st) => { ligado = st === 'SUBSCRIBED' })
  const ordens = supabase.channel('natal-ordens:' + jogoId)
    .on('broadcast', { event: 'o' }, ({ payload }) => { if (!perdeu) { partida.ordem(payload as Ordem); sujo = true } })
    .subscribe()

  const salvar = () => supabase.from('natal_estados').upsert({ jogo_id: jogoId, estado: { ...partida.retrato(), dono, desde } satisfies Salvo, updated_at: new Date().toISOString() }).then(() => {})
  const quadro = (agora: number) => {
    if (perdeu) return
    partida.avancar(partida.agora + Math.max(0, Math.min(agora - antes, 3000)))
    antes = agora
    // Mudou algo que os outros precisam ver já?
    const nova = partida.avisos.length + '|' + (partida.avisos[partida.avisos.length - 1]?.n ?? 0) + '|' + partida.quantosEstragos() + partida.vencedor + partida.apagao + partida.armadilhas.length + (partida.agora >= 0)
      + partida.tokens.map((t) => `${t.canal?.inicio ?? ''},${t.fora?.ate ?? ''},${t.toca ?? ''},${t.leva ?? ''},${t.disfarceAte},${t.itens.length},${t.forca}`).join(';')
    if (nova !== marca) { marca = nova; sujo = true }
    if (ligado && agora - enviado >= (sujo ? MINIMO : BATIDA)) {
      enviado = agora; sujo = false
      void canal.send({ type: 'broadcast', event: 'e', payload: { desde, estado: partida.retrato() } })
    }
    if (partida.vencedor) {
      if (encerrou) return
      encerrou = true
      void supabase.from('natal_jogos').update({ status: 'fim', vencedor: partida.vencedor }).eq('id', jogoId).then(() => {})
    } else if (agora - salvo >= SALVAR) { salvo = agora; void salvar() }
  }
  // Aba escondida para de desenhar, mas a partida dos outros não pode parar: o relógio
  // de um worker continua batendo.
  const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)'], { type: 'text/javascript' }))
  const relogio = new Worker(url)
  relogio.onmessage = () => { if (document.hidden) quadro(performance.now()) }

  return {
    ordenar: (o) => { partida.ordem(o); sujo = true },
    quadro, esperando: () => false, substituida: () => perdeu, conectados: () => online,
    fechar: () => {
      relogio.terminate(); URL.revokeObjectURL(url)
      void supabase.removeChannel(canal); void supabase.removeChannel(ordens)
    },
  }
}

/** `meus`: fichas desta conta na partida. Quase sempre uma só; a primeira começa na mão. */
export function ligarJogador(partida: Partida, jogoId: string, meus: string[]): Ligacao {
  let meu = meus[0] ?? null
  let antes = performance.now(), visto = -Infinity, seq = 0, acesso = ''
  const canal: RealtimeChannel = supabase.channel('natal:' + jogoId, { config: { broadcast: { self: false }, presence: { key: meu ?? 'plateia' } } })
  canal
    .on('broadcast', { event: 'e' }, ({ payload }) => {
      visto = performance.now()
      partida.receber((payload as { estado: Estado }).estado, meu, seq)
    })
    .subscribe((st) => { if (st === 'SUBSCRIBED') void canal.track({}) })
  const lerAcesso = () => supabase.auth.getSession().then(({ data }) => { acesso = data.session?.access_token ?? '' })
  void lerAcesso()
  const { data: sessao } = supabase.auth.onAuthStateChange((_, s) => { acesso = s?.access_token ?? '' })
  const esperando = () => performance.now() - visto > SILENCIO

  return {
    ordenar: (o) => {
      const t = partida.token(o.q)
      if (!t || !meus.includes(o.q) || esperando()) return
      meu = o.q
      seq = Math.max(Date.now(), seq + 1)
      const corpo: Ordem = { ...o, s: seq, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10 }
      // O movimento começa aqui na hora; as ações esperam a resposta do mestre.
      if (o.t === 'ir' || o.t === 'dir') partida.ordem(o)
      else { t.rota = []; t.dir = null }
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${acesso}` },
        body: JSON.stringify({ messages: [{ topic: 'natal-ordens:' + jogoId, event: 'o', payload: corpo, private: false }] }),
      }).catch(() => { /* sem rede: o próximo retrato corrige */ })
    },
    quadro: (agora) => {
      const dt = Math.min(agora - antes, 250)
      antes = agora
      if (!esperando()) partida.espelhar(dt)
    },
    esperando, substituida: () => false, conectados: () => NINGUEM,
    fechar: () => { sessao.subscription.unsubscribe(); void supabase.removeChannel(canal) },
  }
}
