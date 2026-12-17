// 3.8: fundo estilo Destiny, 100% estático (CSS + SVG). Substitui o Topography
// (WebGL) que mantinha a GPU ocupada o tempo todo e travava a Home.
// variant "home": azul-marinho com órbitas ciano (RF1); "neutral": cinza espacial (RF2).
export default function SiteBackground({ variant = 'neutral' }: { variant?: 'home' | 'neutral' }) {
  const stroke = variant === 'home' ? 'rgba(125,211,252,0.10)' : 'rgba(203,213,225,0.06)'
  const dim = variant === 'home' ? 'rgba(125,211,252,0.05)' : 'rgba(203,213,225,0.035)'
  return (
    <div className={'site-bg site-bg-' + variant} aria-hidden>
      <svg className="site-bg-orrery" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke={stroke} strokeWidth="1" vectorEffect="non-scaling-stroke">
          {[120, 210, 300, 390, 470].map((r) => <circle key={r} cx="640" cy="420" r={r} />)}
          <circle cx="640" cy="420" r="560" stroke={dim} strokeDasharray="2 8" />
          <path d="M640 -200 V1100 M-100 420 H1200" stroke={dim} />
          <path d="M640 150 L910 420 L640 690 L370 420 Z" />
          <path d="M640 300 L760 420 L640 540 L520 420 Z" stroke={dim} />
          <circle cx="160" cy="860" r="140" stroke={dim} />
          <circle cx="160" cy="860" r="90" stroke={dim} />
        </g>
        <g fill={stroke}>
          <circle cx="850" cy="210" r="3" /><circle cx="430" cy="630" r="2.5" /><circle cx="1030" cy="560" r="2" /><circle cx="640" cy="420" r="2" />
        </g>
      </svg>
    </div>
  )
}
