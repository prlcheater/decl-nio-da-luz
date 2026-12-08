import { ELEMENTS } from '@/lib/gameData'

// Gradientes: os mesmos dos elementos (gameData). Sem elemento: prateado.
const slug = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const SILVER: [string, string] = ['#f5f5f5', '#8a8f98']
const GRADIENTS: [string, [string, string]][] = [['prata', SILVER], ...ELEMENTS.map((e) => [slug(e.name), (e.gradient ?? SILVER) as [string, string]] as [string, [string, string]])]

export function gradientId(element: string | null | undefined) {
  const s = element ? slug(element) : 'prata'
  return 'icon-grad-' + (GRADIENTS.some(([id]) => id === s) ? s : 'prata')
}
export function gradientColors(element: string | null | undefined): [string, string] {
  const s = element ? slug(element) : 'prata'
  return GRADIENTS.find(([id]) => id === s)?.[1] ?? SILVER
}

/** Definições SVG dos gradientes, uma vez no app (App.tsx). */
export function IconGradientDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        {GRADIENTS.map(([id, [a, b]]) => (
          <linearGradient key={id} id={'icon-grad-' + id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={a} />
            <stop offset="100%" stopColor={b} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  )
}
