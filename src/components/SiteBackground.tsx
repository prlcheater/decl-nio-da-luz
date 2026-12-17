import type { CSSProperties, ReactNode } from 'react'

// 3.8.1: fundo estilo Destiny (Beyond Light). Órrery em camadas de SVG que giram
// devagar em sentidos opostos, como engrenagens, e brilhos sutis que passam pelos
// anéis. Só transform/opacity animam: roda no compositor, sem WebGL.
// "home": cinza espacial escuro; "neutral" (área do player): um pouco mais escuro.
const S = 'rgba(190, 205, 220, 0.075)'
const D = 'rgba(190, 205, 220, 0.045)'

function Layer({ dur, rev, glint, children }: { dur: number; rev?: boolean; glint?: { top: string; delay: string }; children: ReactNode }) {
  const style = { '--dur': `${dur}s` } as CSSProperties
  return (
    <div className={'bg-gear' + (rev ? ' bg-gear-rev' : '')} style={style}>
      <svg viewBox="-500 -500 1000 1000" className="absolute inset-0 h-full w-full" aria-hidden>
        <g fill="none" stroke={S} strokeWidth="1.1">{children}</g>
      </svg>
      {glint && <span className="bg-glint" style={{ top: glint.top, animationDelay: glint.delay }} />}
    </div>
  )
}

const star = (r: number, n: number, step: number) =>
  Array.from({ length: n }, (_, i) => {
    const t = ((i * step) % n) * (2 * Math.PI) / n - Math.PI / 2
    return `${(r * Math.cos(t)).toFixed(1)},${(r * Math.sin(t)).toFixed(1)}`
  }).join(' ')

const ticks = (r: number, n: number, len: number) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i * 2 * Math.PI) / n
    const c = Math.cos(t), s = Math.sin(t)
    return `M${(r * c).toFixed(1)} ${(r * s).toFixed(1)}L${((r + len) * c).toFixed(1)} ${((r + len) * s).toFixed(1)}`
  }).join('')

export default function SiteBackground({ variant = 'neutral' }: { variant?: 'home' | 'neutral' }) {
  return (
    <div className={'site-bg site-bg-' + variant} aria-hidden>
      <div className="bg-orrery">
        <Layer dur={420} glint={{ top: '2%', delay: '0s' }}>
          <circle r="480" />
          <path d={ticks(480, 180, 6)} stroke={D} />
          <circle r="455" stroke={D} strokeDasharray="1 7" />
        </Layer>
        <Layer dur={300} rev glint={{ top: '12%', delay: '-6s' }}>
          <circle r="380" />
          <polygon points={star(380, 7, 3)} stroke={D} />
          <path d="M0 -380 L0 -340 M0 380 L0 340" />
          <rect x="-5" y="-385" width="10" height="10" transform="rotate(45 0 -380)" />
        </Layer>
        <Layer dur={200} glint={{ top: '21%', delay: '-11s' }}>
          <circle r="290" stroke={D} />
          <path d="M290 0 A290 290 0 0 1 -145 251" />
          <path d={ticks(290, 48, 10)} />
          <circle cx="-205" cy="-205" r="4" />
        </Layer>
        <Layer dur={140} rev>
          <circle r="190" strokeDasharray="2 10" />
          <polygon points={star(190, 4, 1)} stroke={D} />
          <circle r="120" stroke={D} />
        </Layer>
        <svg viewBox="-500 -500 1000 1000" className="bg-gear" style={{ animation: 'none' }} aria-hidden>
          <path d="M0 -700 V700 M-700 0 H700" stroke={D} strokeWidth="0.8" />
        </svg>
      </div>
      <span className="bg-streak" />
    </div>
  )
}
