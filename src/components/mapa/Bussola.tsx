// 4.4.2: bússola dos mapas de setor. O norte é sempre o topo do mapa, então as
// letras ficam paradas; giram só o aro e a agulha, por transform, em camadas próprias.
const layer = 'absolute inset-0 h-full w-full overflow-visible'
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10)
const LETTERS = [['N', 50, 20], ['E', 80, 50], ['S', 50, 80], ['O', 20, 50]] as const

export default function Bussola({ color }: { color: string }) {
  return (
    <div className="pointer-events-none relative h-[84px] w-[84px] sm:h-28 sm:w-28" role="img" aria-label="Bússola: o norte fica no topo do mapa">
      <svg viewBox="0 0 100 100" className={layer} aria-hidden>
        <circle cx={50} cy={50} r={41} fill="#08090a" fillOpacity={0.6} stroke="#d4d4d8" strokeOpacity={0.35} strokeWidth={0.7} />
        <circle cx={50} cy={50} r={19} fill="none" stroke="#d4d4d8" strokeOpacity={0.18} strokeWidth={0.6} />
        <path d="M50 5l3 5h-6z" fill={color} />
      </svg>
      <svg viewBox="0 0 100 100" className={layer + ' bussola-aro'} fill="none" aria-hidden>
        {TICKS.map((d) => <path key={d} d={d % 30 ? 'M50 3.5v2' : 'M50 2v4'} stroke="#d4d4d8" strokeOpacity={d % 30 ? 0.3 : 0.6} strokeWidth={0.8} transform={`rotate(${d} 50 50)`} />)}
        <path d="M50 12.5a37.5 37.5 0 0 1 32.5 18.75M50 87.5a37.5 37.5 0 0 1 -32.5 -18.75" stroke={color} strokeOpacity={0.5} strokeWidth={0.8} />
      </svg>
      <svg viewBox="0 0 100 100" className={layer + ' bussola-agulha'} aria-hidden>
        <path d="M50 33l4 17h-8z" fill={color} />
        <path d="M50 67l4 -17h-8z" fill="#d4d4d8" fillOpacity={0.35} />
        <circle cx={50} cy={50} r={1.8} fill="#08090a" />
      </svg>
      <svg viewBox="0 0 100 100" className={layer + ' font-title'} aria-hidden>
        {LETTERS.map(([l, x, y]) => <text key={l} x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={l === 'N' ? 13 : 11} fontWeight={700} fill={l === 'N' ? color : '#e4e4e7'}>{l}</text>)}
      </svg>
    </div>
  )
}
