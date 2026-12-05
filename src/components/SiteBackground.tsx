import Topography from '@/components/Topography'

// Fundo do site (React Bits "Topography"): paisagem 3D em curvas de nível.
// O canvas é transparente — o #101010 do `.site-bg` fica por baixo e as linhas
// brilham na cor abaixo. Vale para todas as rotas (renderizado no App).
export default function SiteBackground() {
  return (
    <div className="site-bg">
      <Topography
        color="#b497cf"
        lineCount={26}
        lineWidth={1.2}
        elevation={1}
        foreground={0.2}
        tilt={24}
        speed={0.25}
        direction="forward"
        glow={1}
        depthOfField={0.7}
        fog={0.35}
        hoverEffect="light"
        clickEffect="pulse"
        majorLines
        scale={1}
        detail={0.35}
        morph={0.2}
        brightness={1}
        markers="dots"
        glitch={0.35}
        opacity={1}
        mouseInteraction
        mouseRadius={1}
        mouseStrength={0.6}
        trail={0.3}
        parallax={0.5}
        intro
        lightMode={false}
      />
    </div>
  )
}
