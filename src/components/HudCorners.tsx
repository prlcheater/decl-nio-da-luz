/** Cantos de HUD (quatro "colchetes") em volta do pai (que precisa ser `relative`). */
export default function HudCorners({ color, className = '' }: { color: string; className?: string }) {
  const c = 'pointer-events-none absolute h-2.5 w-2.5 border-current'
  return (
    <span aria-hidden className={'hud-corners ' + className} style={{ color }}>
      <span className={c + ' left-0 top-0 border-l-2 border-t-2'} />
      <span className={c + ' right-0 top-0 border-r-2 border-t-2'} />
      <span className={c + ' bottom-0 left-0 border-b-2 border-l-2'} />
      <span className={c + ' bottom-0 right-0 border-b-2 border-r-2'} />
    </span>
  )
}
