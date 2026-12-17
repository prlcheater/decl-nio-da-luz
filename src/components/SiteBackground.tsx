import NeonGlyphs from '@/components/NeonGlyphs'

// 3.9.1: NeonGlyphs plano e nítido. Sem perspectiva (tilt/sway 0, uma camada só),
// sem brilho, rastro ou aberração (o borrado), sem interação de mouse; 55%.
// Com uma camada o shader fica leve, então volta à resolução cheia.
export default function SiteBackground() {
  return (
    <div className="site-bg" aria-hidden>
      <NeonGlyphs
        colors={['#333333', '#12222e', '#676767', '#333333', '#2b1428']}
        cellSize={16} depth={1} tilt={0} turn={0} perspective={60} sway={0}
        density={0.28} speed={0.1275} trails={0} glow={0} scramble={0.5}
        fade={0.75} aberration={0} mouseInteraction={false} burstOnClick={false}
        characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?!"
        rotation={0} flicker={0.5} brightness={2.2} variation={0} opacity={0.55}
        intro lightMode={false} dpr={1}
      />
    </div>
  )
}
