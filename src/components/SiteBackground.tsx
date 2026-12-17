import NeonGlyphs from '@/components/NeonGlyphs'

// 3.9: fundo do site = NeonGlyphs (React Bits) a 75% de opacidade, sobre cinza
// escuro. dpr 1 para segurar o custo do shader em telas de alta densidade.
export default function SiteBackground() {
  return (
    <div className="site-bg" aria-hidden>
      <NeonGlyphs
        colors={['#333333', '#12222e', '#676767', '#333333', '#2b1428']}
        cellSize={16} depth={12} tilt={25} turn={0} perspective={60} sway={0.5}
        density={0.1} speed={0.15} trails={0.25} glow={0.75} scramble={0.5}
        fade={0.75} aberration={0.5} mouseInteraction burstOnClick
        characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?!"
        rotation={0} flicker={0.5} brightness={1} variation={0} opacity={0.75}
        intro lightMode={false} dpr={0.5}
      />
    </div>
  )
}
