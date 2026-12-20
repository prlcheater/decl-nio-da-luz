import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as Toque } from 'react'
import { BellRing, Drumstick, Eye, EyeOff, Gift, Heater, LightbulbOff, Power, Star, type LucideIcon } from 'lucide-react'
import { ALAS, ALTURA, CASA, FERRAMENTAS, LARGURA, LISTA_OBJETIVOS, NOME_ALA, type Objetivo } from '@/lib/natal/mapa'
import { FORCA, Partida, TEMPOS, type Config, type Jogador, type Ordem } from '@/lib/natal/motor'
import { ligarJogador, ligarLocal, ligarMestre, type Ligacao, type Salvo } from '@/lib/natal/rede'
import { COR_ALA, desenharMinimapa, desenharQuadro, pintarCenario, pontoNoMinimapa, type Cena } from '@/lib/natal/desenho'

function Rena({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M9 10 7 6 3 4M7 6l1-4M15 10l2-4 4-2M17 6l-1-4M8 10h8l.5 4-2.5 7h-4l-2.5-7zM10.5 18h3" />
    </svg>
  )
}

const OBJETO: Record<Objetivo, { nome: string; icone: LucideIcon | typeof Rena }> = {
  ceia: { nome: 'Peru', icone: Drumstick },
  aquecedor: { nome: 'Aquecedor', icone: Heater },
  estrela: { nome: 'Estrela', icone: Star },
  renas: { nome: 'Renas', icone: Rena },
  presentes: { nome: 'Presentes', icone: Gift },
}
const TECLAS: Record<string, [number, number]> = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
}
/** Falas da abertura, com a hora de cada uma (ms desde o começo da cena). */
const FALAS: [number, string][] = [[6200, 'O Natal estava indo bem…'], [8500, 'Até as luzes acabarem…'], [10800, 'Eles estão aqui!']]
const PAINEL = 'bg-[#0b1020]/85'

/** local: um aparelho controla todos. mestre: roda a partida e manda para os outros.
 *  jogador: controla só as fichas da conta (`meus`); sem nenhuma, assiste ao mapa inteiro.
 *  Uma segunda conta de mestre também entra como jogador. */
export type Modo = { tipo: 'local' } | { tipo: 'mestre'; jogoId: string; estado: Salvo | null; meus: string[] } | { tipo: 'jogador'; jogoId: string; meus: string[] }
/** Sem contato por este tempo, outra conta de mestre pode assumir a partida (ms). */
const ASSUMIR_APOS = 6000
/** Espera antes de insistir numa direção que o jogo não aceitou (ms). */
const REPETIR_ORDEM = 200

export default function NatalJogo({ jogadores, config, modo, aoSair, aoRepetir, aoPerder, aoAssumir }: { jogadores: Jogador[]; config: Config; modo: Modo; aoSair: () => void; aoRepetir?: () => void; aoPerder?: () => void; aoAssumir?: () => void }) {
  const manda = modo.tipo !== 'jogador'
  const tela = useRef<HTMLCanvasElement>(null)
  const mini = useRef<HTMLCanvasElement>(null)
  // Uma partida por montagem: partida nova troca a `key` deste componente.
  const partida = useMemo(() => {
    const p = new Partida(jogadores, config)
    if (modo.tipo === 'mestre' && modo.estado) p.restaurar(modo.estado)
    return p
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const ligacao = useRef<Ligacao | null>(null)
  const ordenar = useRef<(o: Ordem) => void>(() => {})
  const meus = modo.tipo === 'local' ? [] : modo.meus
  const plateia = modo.tipo === 'jogador' && !meus.length
  const [quemId, setQuemId] = useState(meus[0] ?? jogadores[0].id)
  const [tudo, setTudo] = useState(plateia)
  const [miniGrande, setMiniGrande] = useState(false)
  const [luzes, setLuzes] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const [, atualizar] = useReducer((n: number) => n + 1, 0)
  // O mestre que roda a partida controla todos; quem tem mais de uma ficha nela troca entre as suas.
  const controlo = (j: { id: string }) => manda || meus.includes(j.id)
  const visto = useRef({ quemId, tudo })
  visto.current = { quemId, tudo }
  const cena = useRef<Cena | null>(null)
  /** Apertos de F ainda não mandados: vão juntos, para não encher a rede. */
  const apertos = useRef(0)
  const debater = () => { const t = partida.token(visto.current.quemId); if (!plateia && t && (t.fora?.tipo === 'preso' || partida.agarrado(t))) apertos.current++ }

  useEffect(() => {
    const rede = ligacao.current = modo.tipo === 'local' ? ligarLocal(partida) : modo.tipo === 'mestre' ? ligarMestre(partida, modo.jogoId, modo.estado?.desde) : ligarJogador(partida, modo.jogoId, modo.meus)
    // Direção mandada por último, para só mandar de novo quando muda.
    let direcao = '', ordenadoEm = 0, debateuEm = 0, travado = false
    ordenar.current = (o) => {
      if (o.t === 'ir') direcao = ''
      // Ação demorada com a tecla ainda apertada: não deixa o passo cancelar.
      if (o.t === 'fazer') { const a = partida.acoes(o.q).find((x) => x.tipo === o.tipo && x.alvo === o.alvo); travado = !!a?.duracao }
      rede.ordenar(o)
    }
    const canvas = tela.current!, c = canvas.getContext('2d', { alpha: false })!, m = mini.current!, cm = m.getContext('2d')!
    const teclas = new Set<string>()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const atual: Cena = cena.current = {
      cenario: pintarCenario(2), nevoa: document.createElement('canvas'), partida, quem: null, camera: { x: LARGURA / 2, y: ALTURA / 2, zoom: 1 },
    }
    let quadro = 0, anterior = performance.now(), hud = 0, primeira = true

    // As fontes do site podem chegar depois da primeira pintura.
    let vivo = true
    document.fonts.ready.then(() => { if (vivo) atual.cenario = pintarCenario(2) })

    const ajustar = () => {
      canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr
      m.width = m.clientWidth * dpr; m.height = m.clientHeight * dpr
    }
    const observador = new ResizeObserver(ajustar)
    observador.observe(canvas); observador.observe(m); ajustar()

    const rodar = (agora: number) => {
      quadro = requestAnimationFrame(rodar)
      const dt = agora - anterior
      anterior = agora
      const { quemId: id } = visto.current, estreia = partida.agora < 0, geral = visto.current.tudo || estreia
      let dx = 0, dy = 0
      for (const k of teclas) { dx += TECLAS[k][0]; dy += TECLAS[k][1] }
      const eu = partida.token(id)
      const nova = dx || dy ? `${dx},${dy}` : ''
      if (nova !== direcao) travado = false
      // Também repete enquanto anda: leva a posição certa para o mestre e retoma depois de um tropeço.
      const repetir = nova && !travado && agora - ordenadoEm > (eu?.dir ? 500 : REPETIR_ORDEM)
      if (eu && (nova !== direcao || repetir)) {
        direcao = nova; ordenadoEm = agora
        rede.ordenar({ q: id, t: 'dir', dir: nova ? [dx, dy] : null })
      }
      if (apertos.current && agora - debateuEm > 200) {
        debateuEm = agora
        rede.ordenar({ q: id, t: 'forca', n: apertos.current }); apertos.current = 0
      }
      rede.quadro(agora)

      const quem = eu ?? null, w = canvas.clientWidth, h = canvas.clientHeight, cam = atual.camera
      atual.quem = geral ? null : quem
      const zoom = geral ? Math.min(w / LARGURA, h / ALTURA) : Math.max(0.9, Math.min(2.2, Math.max(w / 960, h / 600)))
      const limitar = (v: number, meia: number, total: number) => (meia * 2 >= total ? total / 2 : Math.max(meia, Math.min(total - meia, v)))
      const ax = limitar(geral || !quem ? LARGURA / 2 : quem.x, w / 2 / zoom, LARGURA), ay = limitar(geral || !quem ? ALTURA / 2 : quem.y, h / 2 / zoom, ALTURA + (quem?.fora?.tipo === 'preso' ? 130 : 0)) // a cela fica embaixo: sobe para os botões não a cobrirem
      const f = primeira ? 1 : 1 - Math.exp(-dt / 110)
      primeira = estreia // a câmera só desliza depois da abertura
      cam.x += (ax - cam.x) * f; cam.y += (ay - cam.y) * f; cam.zoom += (zoom - cam.zoom) * f
      if (canvas.width && canvas.height) desenharQuadro(c, canvas.width, canvas.height, dpr, atual, agora / 1000)
      // O resto da tela não precisa de 60 quadros.
      if (agora - hud > 120) { hud = agora; desenharMinimapa(cm, m.width, m.height, partida, atual.quem, agora / 1000); atualizar() }
    }
    quadro = requestAnimationFrame(rodar)

    const desce = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), id = visto.current.quemId
      if (plateia) return
      if (TECLAS[k]) { teclas.add(k); e.preventDefault() }
      else if (e.repeat) return
      else if (k === 'f') debater()
      else if (k === 'e' || k === 'q') { const a = partida.acoes(id).find((x) => !x.motivo && (x.tipo === 'armadilha') === (k === 'q')); if (a) ordenar.current({ q: id, t: 'fazer', tipo: a.tipo, alvo: a.alvo }) }
      else if (/^[1-9]$/.test(k)) { const j = partida.tokens.filter(controlo)[Number(k) - 1]; if (j) trocar.current(j.id) }
    }
    const sobe = (e: KeyboardEvent) => teclas.delete(e.key.toLowerCase())
    const solta = () => teclas.clear()
    window.addEventListener('keydown', desce); window.addEventListener('keyup', sobe); window.addEventListener('blur', solta)
    return () => {
      vivo = false
      rede.fechar(); ligacao.current = null
      cancelAnimationFrame(quadro); observador.disconnect()
      window.removeEventListener('keydown', desce); window.removeEventListener('keyup', sobe); window.removeEventListener('blur', solta)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partida])

  const trocar = useRef<(id: string) => void>(() => {})
  trocar.current = (id) => {
    if (partida.token(quemId)?.dir) ordenar.current({ q: quemId, t: 'dir', dir: null })
    apertos.current = 0
    setQuemId(id); setLuzes(false)
  }
  const ir = (para: { x: number; y: number }) => { if (!plateia) ordenar.current({ q: quemId, t: 'ir', para }) }

  const tocarMapa = (e: Toque<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), cam = cena.current!.camera
    ir({ x: cam.x + (e.clientX - r.left - r.width / 2) / cam.zoom, y: cam.y + (e.clientY - r.top - r.height / 2) / cam.zoom })
  }
  const tocarMini = (e: Toque<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    // No celular o primeiro toque só amplia; o segundo escolhe para onde ir.
    if (r.width < 200) { setMiniGrande(true); return }
    ir(pontoNoMinimapa((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height))
    setMiniGrande(false)
  }

  const quem = partida.token(quemId)!
  const agarrado = partida.agarrado(quem), preso = quem.fora?.tipo === 'preso'
  const estreia = partida.agora < 0, fala = FALAS.filter(([em]) => partida.agora + TEMPOS.abertura >= em).pop()?.[1]
  const acoes = plateia ? [] : partida.acoes(quemId).filter((a) => a.tipo !== quem.canal?.tipo || a.alvo !== quem.canal.alvo).filter((a) => !agarrado || !a.motivo)
  const resta = Math.max(0, Math.ceil((partida.fim - partida.agora) / 1000))
  const perigo = tudo ? 0 : partida.perigo(quem)
  const luz = Math.max(0, Math.ceil((partida.luzLivre - partida.agora) / 1000))
  const segundos = (ate: number) => Math.max(0, Math.ceil((ate - partida.agora) / 1000))
  const sono = plateia ? 0 : partida.sono(quem)
  const esperando = !!ligacao.current?.esperando(), substituida = !!ligacao.current?.substituida()
  const online = ligacao.current?.conectados()
  // Outro mestre assumiu: este aparelho volta para a partida como jogador.
  useEffect(() => { if (substituida) aoPerder?.() }, [substituida, aoPerder])
  // Conta o silêncio aqui, para a primeira conexão não parecer abandono.
  const calado = useRef(0)
  if (!esperando) calado.current = 0
  else if (!calado.current) calado.current = performance.now()
  const podeAssumir = !!aoAssumir && esperando && performance.now() - calado.current > ASSUMIR_APOS
  const recado = plateia ? 'Você está assistindo.'
    : quem.fora?.tipo === 'preso' ? `Preso no Porão. Foge em ${segundos(quem.fora.ate)} s: aperte F sem parar ou espere o resgate.`
    : quem.fora?.tipo === 'cochilo' ? `Cochilou de tanto vigiar. Acorda em ${segundos(quem.fora.ate)} s`
    : quem.fora?.tipo === 'armadilha' ? `Preso na armadilha por ${segundos(quem.fora.ate)} s`
    : quem.fora ? `Dormindo… acorda em ${segundos(quem.fora.ate)} s`
    : quem.toca !== null ? `Escondido por mais ${segundos(quem.tocaAte)} s`
    : partida.disfarcado(quem) ? `Você é uma rena por mais ${segundos(quem.disfarceAte)} s`
    : quem.leva ? 'Leve a rena até o Estábulo.'
    : sono ? `Está dando sono… circule! (${sono} s)`
    : quem.itens.length ? `Com você: ${quem.itens.map((f) => FERRAMENTAS[f].nome).join(' e ')}`
    : partida.agora < 7000 ? (quem.papel === 'grinch' ? 'Você é um Grinch. Estrague os cinco objetivos!' : 'Você é ajudante do Noel. Proteja a casa!') : ''
  // A armadilha tem tecla própria, para o E não gastar uma sem querer.
  const daTecla = acoes.find((a) => !a.motivo && a.tipo !== 'armadilha')

  return (
    <div className="fixed inset-0 z-50 select-none overflow-hidden bg-[#3d5180] font-body text-white">
      <canvas ref={tela} data-testid="natal-mapa" onPointerDown={tocarMapa} className="absolute inset-0 h-full w-full touch-none" />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3" style={{ visibility: estreia ? 'hidden' : undefined }}>
        <div className="pointer-events-auto flex max-h-[55vh] flex-col gap-1.5 overflow-y-auto">
          {(manda || meus.length > 1) && partida.tokens.filter(controlo).map((j, i) => (
            <button key={j.id} onClick={() => trocar.current(j.id)} title={`${j.nome} (tecla ${i + 1})`} aria-pressed={j.id === quemId}
              className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-1 transition-opacity md:pr-3 ${PAINEL} ${j.id === quemId ? '' : 'opacity-55 hover:opacity-100'}`}>
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full" style={{ background: j.papel === 'grinch' ? '#1f5a3a' : '#7c2433' }}>
                {j.foto ? <img src={j.foto} alt="" className="h-full w-full object-cover object-[50%_12%]" /> : <span className="font-title text-xs font-bold">{j.nome.slice(0, 2).toUpperCase()}</span>}
              </span>
              <span className="hidden max-w-28 truncate text-xs md:block" style={{ color: j.papel === 'grinch' ? '#8ff0b4' : undefined }}>{j.nome}</span>
              {online?.has(j.id) && <span title="Conectado" className="mr-1 hidden h-2 w-2 rounded-full bg-[#57e08a] md:block" />}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2 md:absolute md:left-1/2 md:top-3 md:-translate-x-1/2">
          <p className={`min-w-28 rounded-lg px-4 py-1 text-center font-body text-3xl [font-variant-numeric:lining-nums_tabular-nums] ${PAINEL}`} style={{ color: resta <= 60 ? '#ff7f93' : undefined }}>
            {Math.floor(resta / 60)}:{String(resta % 60).padStart(2, '0')}
          </p>
          <ul className={`flex gap-0.5 rounded-lg p-0.5 md:gap-3 md:p-2 ${PAINEL}`}>
            {LISTA_OBJETIVOS.map((o) => {
              const { nome, icone: Icone } = OBJETO[o], ruim = partida.sabido(o, tudo && manda ? 'grinch' : quem.papel)
              return (
                <li key={o} title={`${nome}: ${ruim ? 'estragado' : 'tudo certo'}`} aria-label={`${nome}: ${ruim ? 'estragado' : 'tudo certo'}`}
                  className={`grid h-9 w-9 place-items-center rounded-md md:h-12 md:w-12 ${ruim ? 'bg-[#d7263d] text-white' : 'text-[#8ff0b4]'}`}>
                  <Icone className="h-6 w-6 md:h-8 md:w-8" />
                </li>
              )
            })}
          </ul>
          <div className="flex flex-col items-center gap-1" aria-live="polite">
            {partida.avisos.slice(-1).map((a) => (
              <p key={a.n} className="natal-aviso max-w-[52vw] rounded-lg px-3 py-1.5 text-center text-sm" style={{ background: a.lado === 'grinch' ? '#1d6b40' : '#a51f35' }}>{a.texto}</p>
            ))}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex gap-1.5">
            {manda && <button onClick={() => setTudo((v) => !v)} title={tudo ? 'Ver como o personagem' : 'Ver o mapa inteiro'} aria-label={tudo ? 'Ver como o personagem' : 'Ver o mapa inteiro'}
              className={`grid h-10 w-10 place-items-center rounded-lg ${PAINEL}`}>{tudo ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
            <button onClick={() => setSaindo(true)} aria-label={manda ? 'Encerrar' : 'Sair'} className="flex h-10 min-w-10 items-center justify-center gap-2 rounded-lg bg-[#a51f35] font-title text-sm font-semibold md:px-4"><Power size={17} /><span className="hidden md:inline">{manda ? 'Encerrar' : 'Sair'}</span></button>
          </div>
          <canvas ref={mini} onPointerDown={tocarMini} aria-label="Minimapa" className={`cursor-pointer touch-none rounded-md ${miniGrande ? 'fixed left-1/2 top-1/2 z-20 w-[min(94vw,150vh)] -translate-x-1/2 -translate-y-1/2 shadow-2xl' : 'w-28 [@media(min-width:768px)_and_(min-height:560px)]:w-80'} ${tudo ? 'hidden' : ''}`} style={{ aspectRatio: `${CASA.w} / ${CASA.h}` }} />
          {perigo > 0 && (
            <p className="flex items-center gap-1.5 rounded-lg bg-[#1d6b40] px-2.5 py-1 text-xs" style={{ opacity: 0.45 + perigo * 0.55 }}>
              <BellRing size={15} className="natal-sino" style={{ animationDuration: `${0.9 - perigo * 0.6}s` }} /> Grinch perto
            </p>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3 pb-5" style={{ visibility: estreia ? 'hidden' : undefined }}>
        {recado && <p className={`rounded-lg px-4 py-2 text-center text-sm ${PAINEL}`}>{recado}</p>}
        {agarrado && <p className="rounded-lg bg-[#a51f35] px-4 py-2 text-sm">Seguraram você! Solte-se antes que o prendam.</p>}
        {!plateia && (agarrado || preso) && (
          <button onPointerDown={debater} className="pointer-events-auto relative min-h-16 min-w-56 touch-manipulation overflow-hidden rounded-lg bg-[#14532f] px-6 font-title text-lg font-bold active:scale-95">
            <span className="absolute inset-0 origin-left bg-[#1fa35c] transition-transform duration-150" style={{ transform: `scaleX(${Math.min(1, preso ? 1 - segundos(quem.fora!.ate) / (TEMPOS.preso / 1000) : quem.forca / FORCA.soltar)})` }} />
            <span className="relative">Soltar-se<span className="ml-2 hidden rounded bg-black/30 px-2 py-0.5 md:inline">F</span></span>
          </button>
        )}
        <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
          {acoes.map((a) => (
            <button key={a.tipo + a.alvo} disabled={!!a.motivo} onClick={() => ordenar.current({ q: quemId, t: 'fazer', tipo: a.tipo, alvo: a.alvo })}
              className="min-h-11 rounded-lg px-4 font-title text-sm font-semibold shadow-lg disabled:opacity-50"
              style={{ background: quem.papel === 'grinch' ? '#1d8a50' : '#c22a40' }}>
              {a.rotulo}{a.motivo ? ` · ${a.motivo}` : ''}{(a === daTecla || (a.tipo === 'armadilha' && !a.motivo)) && <span className="ml-2 hidden font-body text-xs text-white/70 md:inline">{a === daTecla ? 'E' : 'Q'}</span>}
            </button>
          ))}
        </div>
        {!plateia && quem.papel === 'grinch' && !quem.fora && (
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            {luzes && !partida.apagao && luz === 0 && (
              <div className={`flex max-w-[94vw] flex-wrap justify-center gap-1 rounded-lg p-1.5 ${PAINEL}`}>
                {ALAS.map((a) => (
                  <button key={a} onClick={() => { ordenar.current({ q: quemId, t: 'luz', ala: a }); setLuzes(false) }} className="min-h-10 rounded-md px-3 text-sm hover:bg-white/10">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: COR_ALA[a] }} />{NOME_ALA[a]}
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => setLuzes((v) => !v)} disabled={!!partida.apagao || luz > 0} aria-expanded={luzes} className={`flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-60 ${PAINEL}`}>
              <LightbulbOff size={18} />{partida.apagao ? `Sem luz: ${NOME_ALA[partida.apagao]}` : luz > 0 ? `Apagar a luz em ${luz} s` : 'Apagar a luz'}
            </button>
          </div>
        )}
      </div>

      {miniGrande && <button aria-label="Fechar o minimapa" onClick={() => setMiniGrande(false)} className="absolute inset-0 bg-[#060914]/60" />}

      {estreia && !esperando && (
        <div className="absolute inset-0 grid place-items-center p-6">
          {fala && <p key={fala} aria-live="polite" className="natal-fala text-center font-title text-3xl font-bold md:text-5xl">{fala}</p>}
          {manda && <button onClick={() => { partida.agora = 0 }} className="absolute bottom-5 right-5 min-h-11 rounded-lg bg-white/10 px-5 font-title text-sm font-semibold">Pular</button>}
        </div>
      )}

      {esperando && !partida.vencedor && (
        <div className="absolute inset-x-0 top-1/3 z-10 grid place-items-center p-6">
          <div className="rounded-lg bg-[#060914]/90 px-6 py-4 text-center text-sm">
            <p>{podeAssumir ? 'O aparelho que abriu a partida não responde.' : 'Conectando com o mestre…'}</p>
            {podeAssumir && <button onClick={aoAssumir} className="mt-3 min-h-11 rounded-lg bg-[#c22a40] px-5 font-title text-sm font-semibold">Continuar a partida por aqui</button>}
          </div>
        </div>
      )}

      {saindo && !partida.vencedor && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#060914]/70 p-6" role="dialog" aria-modal="true" aria-label={manda ? 'Encerrar a partida' : 'Sair da partida'}>
          <div className="rounded-lg bg-[#121316] p-6 text-center">
            <p className="font-title text-xl font-bold">{manda ? 'Encerrar a partida?' : 'Sair da partida?'}</p>
            <p className="mt-2 text-sm text-white/75">{manda ? 'A partida acaba sem vencedor para todos.' : 'Ela continua sem você. Dá para voltar pela Área do Player.'}</p>
            <div className="mt-5 flex justify-center gap-2">
              <button onClick={aoSair} className="min-h-11 rounded-lg bg-[#c22a40] px-5 font-title text-sm font-semibold">{manda ? 'Encerrar agora' : 'Sair agora'}</button>
              <button onClick={() => setSaindo(false)} className="min-h-11 rounded-lg bg-white/10 px-5 font-title text-sm font-semibold">Continuar</button>
            </div>
          </div>
        </div>
      )}

      {partida.vencedor && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-[#060914]/80 p-6">
          <div className="text-center">
            <p className="font-title text-4xl font-bold md:text-5xl" style={{ color: partida.vencedor === 'grinch' ? '#57e08a' : '#ff6b7d' }}>
              {partida.vencedor === 'grinch' ? 'Acabou o Natal!' : 'O Natal está salvo!'}
            </p>
            <p className="mt-3 text-white/80">{partida.vencedor === 'grinch' ? 'Os Grinches estragaram a festa.' : 'Os ajudantes do Noel venceram.'}</p>
            <div className="mt-6 flex justify-center gap-2">
              {aoRepetir && <button onClick={aoRepetir} className="min-h-11 rounded-lg bg-[#c22a40] px-5 font-title text-sm font-semibold">Jogar de novo</button>}
              <button onClick={aoSair} className={`min-h-11 rounded-lg px-5 font-title text-sm font-semibold ${PAINEL}`}>{manda ? 'Trocar os times' : 'Voltar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
