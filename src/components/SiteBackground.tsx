import Topography from '@/components/Topography'

// Em telas de toque o fundo roda mais leve: menos linhas, sem glitch, sem
// marcadores e DPR baixo — a mesma paisagem, bem menos custo de GPU.
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches
// Desktop também leve: o fundo roda o tempo todo atrás de todas as páginas.
const REDUCED = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function SiteBackground() {
  const lite = IS_TOUCH
  return (
    <div className="site-bg">
      <Topography
        color="#ececec"
        lineCount={lite ? 14 : 18}
        lineWidth={1.2}
        elevation={1}
        foreground={0.2}
        tilt={24}
        speed={REDUCED ? 0 : 0.25}
        direction="forward"
        glow={lite ? 0.5 : 0.8}
        depthOfField={0.7}
        fog={0.35}
        hoverEffect="light"
        clickEffect="pulse"
        majorLines
        scale={1}
        detail={lite ? 0.25 : 0.35}
        morph={0.2}
        brightness={1}
        markers='none'
        glitch={0}
        opacity={1}
        mouseInteraction={!lite}
        mouseRadius={1}
        mouseStrength={0.6}
        trail={0.3}
        parallax={0.5}
        intro
        dpr={1}
        lightMode={false}
      />
    </div>
  )
}
