import { useLocation } from 'react-router-dom'
import Topography from '@/components/Topography'
import ShapeGrid from '@/components/ShapeGrid'

// 4.1: site público = Topography (relevo, React Bits); área do player = ShapeGrid.
// Os dois reagem só ao mouse passando (sem pulso no clique). No toque não há hover.
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches
const REDUCED = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function SiteBackground() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/player')) {
    return (
      <div className="site-bg" aria-hidden>
        <ShapeGrid shape="square" direction="diagonal" lineColor="#2a2734" hoverColor="#ffffff" hoverFillColor="#ffffff"
          fillOpacity={0.15} cellSize={40} speed={0.5} tiltX={0} tiltY={0} rainbow={false} lineWidth={1} radius={1.5}
          trail={0.6} glow={0.35} twinkle={0} fade={1} clickCascade={false} intro hoverInteraction={!IS_TOUCH} />
      </div>
    )
  }
  const lite = IS_TOUCH
  return (
    <div className="site-bg" aria-hidden>
      <Topography
        color="#b497cf" lineCount={lite ? 12 : 15} lineWidth={1.2} elevation={1} foreground={0.2} tilt={24}
        speed={REDUCED ? 0 : 0.25} direction="forward" glow={lite ? 0.5 : 0.8} depthOfField={0.7} fog={0.35}
        hoverEffect="light" clickEffect="none" majorLines scale={1} detail={lite ? 0.25 : 0.35} morph={0.2}
        brightness={1} markers="none" glitch={0} opacity={1} mouseInteraction={!lite}
        mouseRadius={1} mouseStrength={0.6} trail={0.3} parallax={0.5} intro dpr={0.75} lightMode={false}
      />
    </div>
  )
}
