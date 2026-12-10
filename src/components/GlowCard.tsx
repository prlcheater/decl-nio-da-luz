import type { CSSProperties, ReactNode } from 'react'

type GlowCardProps = {
  children: ReactNode
  className?: string
  contentClassName?: string
  /** Cor do brilho ao passar o mouse (a cor do conteúdo do card). Padrão: violeta. */
  glow?: string
  /** Borda em gradiente (ex.: as duas cores do elemento ou do planeta). */
  gradient?: readonly [string, string] | readonly string[]
}

// Card leve: só CSS. Sem sombra parada; no hover, um brilho fino nas laterais
// na cor do próprio conteúdo (prop `glow`) e a borda acende.
export default function GlowCard({ children, className = '', contentClassName = 'p-4', glow, gradient }: GlowCardProps) {
  const color = glow ?? gradient?.[0] ?? '#a78bfa'
  const style: CSSProperties & Record<'--glow', string> = { '--glow': color }
  if (gradient && gradient.length >= 2) {
    style.background = `linear-gradient(#171717, #171717) padding-box, linear-gradient(135deg, ${gradient[0]}, ${gradient[gradient.length - 1]}) border-box`
    style.borderColor = 'transparent'
  }
  return (
    <div style={style} className={`glow-card h-full rounded-[14px] border border-neutral-800 bg-neutral-900 transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 ${className}`}>
      <div className={contentClassName}>{children}</div>
    </div>
  )
}
