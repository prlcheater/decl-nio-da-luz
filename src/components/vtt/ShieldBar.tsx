import { memo } from 'react'
import { ShieldHalf } from 'lucide-react'
import { ELEMENTS } from '@/lib/gameData'
import { shieldGradient } from '@/lib/shield'
import type { TargetShield } from '@/lib/combatTypes'

const pct = (a: number, b: number) => `${Math.max(0, Math.min(100, (a / Math.max(1, b)) * 100))}%`

/** 5.11: barra do escudo do inimigo, logo abaixo da vida. Quebrado: fica vazia e riscada. */
export const ShieldBar = memo(function ShieldBar({ shield, detailed = false }: { shield: TargetShield; detailed?: boolean }) {
  const [c1, c2] = shieldGradient(shield.tipo, shield.elemento)
  const broken = shield.current <= 0
  const fraq = ELEMENTS.find((e) => e.name === shield.fraqueza)
  const label = shield.tipo === 'elemental' ? `Escudo de ${shield.elemento}` : 'Escudo de energia'
  const title = `${label}: ${shield.current}/${shield.max}` + (shield.tipo === 'elemental' ? ` · quebra rápido com ${shield.fraqueza} · ${shield.elemento} não faz nada` : ' · todo golpe faz 75%')
  if (detailed) {
    return (
      <div className="mt-1.5" title={title}>
        <div className="flex items-center justify-between gap-2 font-body text-sm text-neutral-400">
          <span className="flex min-w-0 items-center gap-1.5"><ShieldHalf size={14} style={{ color: c1 }} aria-hidden /><span className="truncate">{broken ? 'Escudo quebrado' : label}</span></span>
          <span className="tabular-nums font-semibold text-white">{shield.current}/{shield.max}</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-800">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: pct(shield.current, shield.max), background: `linear-gradient(90deg, ${c1}, ${c2})` }} />
        </div>
        {shield.tipo === 'elemental' && fraq && (
          <p className="mt-1 flex items-center gap-1 font-body text-[11px] text-neutral-400">
            Fraqueza: <fraq.icon size={12} strokeWidth={2} style={{ color: fraq.gradient?.[0] }} aria-hidden /> <span style={{ color: fraq.gradient?.[0] }}>{fraq.name}</span>
          </p>
        )}
      </div>
    )
  }
  return (
    <div className="mt-0.5 flex w-full items-center gap-1" title={title} aria-label={title}>
      {fraq && !broken && <fraq.icon size={10} strokeWidth={2.4} className="shrink-0" style={{ color: fraq.gradient?.[0] }} aria-hidden />}
      <div className={'h-1 flex-1 overflow-hidden rounded-full ' + (broken ? 'bg-neutral-800/60' : 'bg-neutral-800')}>
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: pct(shield.current, shield.max), background: `linear-gradient(90deg, ${c1}, ${c2})` }} />
      </div>
    </div>
  )
})
