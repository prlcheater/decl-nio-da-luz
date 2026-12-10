import type { ReactNode } from 'react'

type GlowCardProps = {
  children: ReactNode
  className?: string
  contentClassName?: string
}

// Card leve: borda e brilho em CSS puro (antes um gradiente seguia o mouse em
// cada card, o que redesenhava a tela inteira a cada movimento).
export default function GlowCard({ children, className = '', contentClassName = 'p-4' }: GlowCardProps) {
  return (
    <div className={`glow-card h-full rounded-[14px] border border-neutral-800 bg-neutral-900 transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:border-violet-400/40 hover:shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_8px_24px_-12px_rgba(139,92,246,0.45)] ${className}`}>
      <div className={contentClassName}>{children}</div>
    </div>
  )
}
