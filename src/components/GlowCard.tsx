import type { CSSProperties, ReactNode } from 'react'
import HudCorners from './HudCorners'

type GlowCardProps = {
  children: ReactNode
  className?: string
  contentClassName?: string
  /** Cor do conteúdo: cantos de HUD e brilho do hover. Padrão: violeta. */
  glow?: string
  /** Borda em gradiente (ex.: as duas cores do elemento ou do planeta). */
  gradient?: readonly [string, string] | readonly string[]
}

// Card padrão (estética HUD, leve): cantos sutis na cor do conteúdo, sem sombra
// parada; no hover, os cantos acendem e um brilho fino aparece nas laterais.
export default function GlowCard({ children, className = '', contentClassName = 'p-4', glow, gradient }: GlowCardProps) {
  const color = glow ?? gradient?.[0] ?? '#a78bfa'
  const style: CSSProperties & Record<'--glow', string> = { '--glow': color }
  if (gradient && gradient.length >= 2) {
    style.background = `linear-gradient(#141416, #141416) padding-box, linear-gradient(135deg, ${gradient[0]}, ${gradient[gradient.length - 1]}) border-box`
    style.borderColor = 'transparent'
  }
  return (
    <div style={style} className={`glow-card relative h-full rounded-[4px] border border-neutral-800 bg-[#141416] transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 ${className}`}>
      <HudCorners color={color} />
      <div className={contentClassName}>{children}</div>
    </div>
  )
}
