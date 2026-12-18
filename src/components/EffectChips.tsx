import { BatteryCharging, Bot, CircleDashed, Crosshair, HeartPulse, Lock, Move, Shield, Sparkles, Swords, Timer, TrendingDown, TrendingUp, Zap, type LucideIcon } from 'lucide-react'
import { AREAS, ATTRIBUTES, EFFECTS, type AbilityDefinition, type EffectKind } from '@/lib/abilityDefinition'
import { CONDITIONS } from '@/lib/conditions'
import { gradientColors } from '@/lib/iconGradients'

const KIND: Record<EffectKind, { Icon: LucideIcon; color: string }> = {
  dano: { Icon: Swords, color: '#f87171' },
  cura: { Icon: HeartPulse, color: '#34d399' },
  escudo: { Icon: Shield, color: '#38bdf8' },
  buff: { Icon: TrendingUp, color: '#fbbf24' },
  debuff: { Icon: TrendingDown, color: '#c084fc' },
  controle: { Icon: Lock, color: '#f472b6' },
  purificacao: { Icon: Sparkles, color: '#e5e7eb' },
  preparacao: { Icon: Crosshair, color: '#a3e635' },
  movimento: { Icon: Move, color: '#22d3ee' },
  invocacao: { Icon: Bot, color: '#94a3b8' },
  energia: { Icon: BatteryCharging, color: '#60a5fa' },
  reacoes: { Icon: Zap, color: '#fcd34d' },
}

function Chip({ Icon, color, label, detail }: { Icon: LucideIcon; color: string; label: string; detail?: string | null }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-body text-[12px] leading-5" style={{ borderColor: color + '55', color, backgroundColor: color + '12' }}>
      <Icon size={12} strokeWidth={2.25} aria-hidden />
      <span className="text-neutral-100">{label}</span>
      {detail && <span className="opacity-80">{detail}</span>}
    </span>
  )
}

/** Efeitos de uma habilidade como etiquetas (no lugar do texto "Dano · Atordoamento…"). */
export default function EffectChips({ definition, fallbackKind }: { definition: AbilityDefinition | null | undefined; fallbackKind?: string | null }) {
  if (!definition) {
    const k = (fallbackKind ?? 'dano') as EffectKind
    const meta = KIND[k] ?? KIND.dano
    return <div className="flex flex-wrap gap-1"><Chip Icon={meta.Icon} color={meta.color} label={EFFECTS[k] ?? 'Dano'} /></div>
  }
  const particleElement = definition.particulas ? definition.effects.find((e) => e.element)?.element ?? null : null
  return (
    <div className="flex flex-wrap gap-1">
      {definition.area && <Chip Icon={CircleDashed} color="#c4b5fd" label={AREAS[definition.area]?.label ?? 'Área'} />}
      {definition.effects.map((e, i) => {
        const meta = KIND[e.kind] ?? KIND.dano
        const detail = e.attribute && e.amount
          ? `${e.kind === 'debuff' ? '−' : '+'}${e.amount} ${ATTRIBUTES[e.attribute]}${e.duration ? ` · ${e.duration}t` : ''}`
          : e.kind === 'invocacao' ? `${definition.summonName || 'Unidade'}${e.duration ? ` · ${e.duration}t` : ''}`
          : e.kind === 'reacoes' ? `+${e.amount ?? '?'} por rodada · ${e.duration ?? '?'} rodada${e.duration === 1 ? '' : 's'}`
          : e.state ? e.state.replaceAll('_', ' ') + (e.duration ? ` · ${e.duration}t` : '') : null
        return <Chip key={i} Icon={meta.Icon} color={meta.color} label={EFFECTS[e.kind]} detail={detail} />
      })}
      {(definition.condicoes ?? []).map((id) => {
        const c = CONDITIONS[id]
        if (!c) return null
        const color = c.element ? gradientColors(c.element)[0] : '#fb923c'
        return <Chip key={id} Icon={Timer} color={color} label={c.name} detail={`${c.turns}t`} />
      })}
      {particleElement && <Chip Icon={Sparkles} color={gradientColors(particleElement)[0]} label="Partículas" detail={particleElement} />}
    </div>
  )
}
