import arquivo from '@/assets/suprema.mp3'

// 5.2.2: som da cinemática da Suprema. Web Audio, e não <audio>, porque no celular o
// navegador só deixa tocar fora de um toque se o áudio já tiver sido liberado por um.
let ctx: AudioContext | null = null
let som: Promise<AudioBuffer | null> | null = null

/** Volume próprio e fixo: não segue o volume nem o mudo da trilha. */
const VOLUME = 0.6

/** Carrega o som ao abrir a mesa e libera o áudio no primeiro toque ou tecla. */
export function prepararSomSuprema() {
  try { ctx ??= new AudioContext() } catch { return () => {} }
  const c = ctx
  som ??= fetch(arquivo).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).catch(() => { som = null; return null })
  const liberar = () => { if (c.state !== 'running') void c.resume().catch(() => {}) }
  liberar()
  window.addEventListener('pointerup', liberar)
  window.addEventListener('keydown', liberar)
  return () => { window.removeEventListener('pointerup', liberar); window.removeEventListener('keydown', liberar) }
}

/** Toca junto com a animação. Devolve a função que encerra, com saída suave. */
export function tocarSomSuprema() {
  const c = ctx, pedido = performance.now()
  let parar = () => {}, fim = false
  if (c && som) void som.then((buffer) => {
    const atraso = (performance.now() - pedido) / 1000
    // Áudio ainda preso ou carregado tarde: melhor sem som do que fora de hora.
    if (!buffer || fim || c.state !== 'running' || atraso > 1) return
    const fonte = c.createBufferSource(), ganho = c.createGain()
    fonte.buffer = buffer
    ganho.gain.value = VOLUME
    fonte.connect(ganho).connect(c.destination)
    fonte.start(0, atraso)
    parar = () => {
      ganho.gain.setValueAtTime(VOLUME, c.currentTime)
      ganho.gain.linearRampToValueAtTime(0, c.currentTime + 0.3)
      fonte.stop(c.currentTime + 0.3)
    }
  })
  return () => { fim = true; parar() }
}
