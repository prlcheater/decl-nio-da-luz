import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// Carrossel de cards que passa para o lado (só transform/opacity animam). Tocar no card do
// centro abre; tocar num do lado traz ele para o centro. Arrastar e as setas do teclado também.
export default function Carrossel<T>({ itens, chave, nome, card, aoAbrir, girar = false, pausado = false }: {
  itens: T[]
  chave: (item: T) => string
  nome: (item: T) => string
  card: (item: T, ativo: boolean) => ReactNode
  aoAbrir: (item: T) => void
  /** Gira sozinho a cada 5 s (para com o mouse em cima ou com movimento reduzido). */
  girar?: boolean
  /** Com uma janela aberta por cima: sem giro e sem setas do teclado. */
  pausado?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [hover, setHover] = useState(false)
  const drag = useRef<number | null>(null)
  const swiped = useRef(false)
  const n = itens.length
  const go = useCallback((d: number) => { if (n) setIndex((i) => (i + d + n) % n) }, [n])
  const atual = Math.min(index, Math.max(0, n - 1))

  useEffect(() => {
    if (!girar || n < 2 || hover || pausado || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => go(1), 5000)
    return () => clearInterval(t)
  }, [girar, n, hover, pausado, go])

  useEffect(() => {
    if (pausado) return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, pausado])

  return (
    <div className="relative mt-10"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onPointerDown={(e) => { drag.current = e.clientX }}
      onPointerUp={(e) => {
        if (drag.current === null) return
        const dx = e.clientX - drag.current
        drag.current = null
        if (Math.abs(dx) > 40) { swiped.current = true; go(dx < 0 ? 1 : -1) }
      }}>
      <div className="lore-stage carousel-fade relative mx-auto h-[25rem] w-full" style={{ perspective: '1200px' }}>
        {itens.map((item, i) => {
          let off = i - atual
          if (off > n / 2) off -= n
          if (off < -n / 2) off += n
          const abs = Math.abs(off)
          const style: CSSProperties = {
            transform: `translateX(-50%) translateX(${off * 68}%) scale(${1 - Math.min(abs, 3) * 0.14}) rotateY(${off * -16}deg)`,
            opacity: abs > 2 ? 0 : 1 - abs * 0.3,
            zIndex: 10 - abs,
            pointerEvents: abs > 2 ? 'none' : 'auto',
            filter: abs ? 'saturate(0.6) brightness(0.8)' : undefined,
          }
          return (
            <div key={chave(item)} className="lore-slot absolute left-1/2 top-0 h-full w-[16.5rem]" style={style} aria-hidden={abs > 2}
              onClickCapture={(e) => {
                if (swiped.current) { swiped.current = false; e.stopPropagation(); return }
                if (abs !== 0) { e.stopPropagation(); go(off) }
              }}>
              <div className="h-full w-full" onClick={() => aoAbrir(item)}>{card(item, abs === 0)}</div>
            </div>
          )
        })}
      </div>

      {n > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button onClick={() => go(-1)} aria-label="Anterior" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronLeft size={16} /></button>
          <div className="flex max-w-[60vw] flex-wrap justify-center">
            {itens.map((item, i) => (
              <button key={chave(item)} onClick={() => setIndex(i)} aria-label={'Ir para ' + nome(item)} className="group flex h-4 items-center justify-center px-0.5">
                <span className={'block h-1.5 rounded-full transition-all duration-300 ' + (i === atual ? 'w-6 bg-white' : 'w-1.5 bg-neutral-600 group-hover:bg-neutral-400')} />
              </button>
            ))}
          </div>
          <button onClick={() => go(1)} aria-label="Próxima" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronRight size={16} /></button>
        </div>
      )}
    </div>
  )
}
