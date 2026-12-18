// Efeitos no card (2.6): partículas, marcas e condições saem de perto do token
// e ficam nos cards do HUD. Partículas e marcas todo mundo vê; condições,
// buffs e debuffs só o mestre, quem aplicou e o dono do alvo.
import { memo } from 'react'
import { ELEMENTS } from '@/lib/gameData'
import { CONDITIONS, type ConditionId } from '@/lib/conditions'
import type { EffectRow, ReactionId } from '@/lib/combatTypes'

const DEFAULT_COLORS: [string, string] = ['#8b5cf6', '#6d28d9']

// Partículas usam o slug sem acento ("glacis"); marcas e reações usam o nome ("Glácis").
export const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const ELEMENT_BY_SLUG = new Map(ELEMENTS.map((e) => [slugify(e.name), { name: e.name, colors: e.gradient ?? DEFAULT_COLORS, icon: e.icon }]))

export function elementInfo(nameOrSlug: string | null | undefined) {
  const info = ELEMENT_BY_SLUG.get(slugify(nameOrSlug ?? ''))
  return { name: info?.name ?? nameOrSlug ?? '', colors: info?.colors ?? DEFAULT_COLORS, icon: info?.icon ?? null }
}

export const REACTION_NAME: Record<ReactionId, string> = {
  vaporizacao: 'Vaporização', derretimento: 'Derretimento', congelamento: 'Congelamento',
  conducao: 'Condução', alastramento: 'Alastramento', germinacao: 'Germinação',
  superconducao: 'Supercondução', sobrecarga: 'Sobrecarga', tormenta: 'Tormenta', nevasca: 'Nevasca', tufao: 'Tufão',
  lamacal: 'Lamaçal', magma: 'Magma', incendio: 'Incêndio',
  luz_ignis: 'Aurora Ígnea', luz_elix: 'Descarga Absoluta', luz_galeo: 'Vendaval Estelar', luz_glacis: 'Cristalização Prismática',
  luz_marine: 'Maré Luminosa', luz_granite: 'Fortitude Primordial', luz_gaia: 'Florescência Divina', luz_umbra: 'Eclipse Total',
}

export type ParticipantFx = { marks: string[]; particles: Map<string, number>; effects: EffectRow[] }

const ATTR_SHORT: Record<string, string> = { attack: 'ATQ', resistance: 'RES', agility: 'AGI', intellect: 'INT', charisma: 'CAR' }

// 3.1: controles das habilidades (não estão no catálogo do front).
const CONTROL_NAME: Record<string, string> = { medo: 'Medo', imobilizacao: 'Imobilização', silencio: 'Silêncio', firmeza: 'Firme' }

/** 4.9: condições e escudo contam turnos de quem carrega (t); buffs, debuffs e marcas contam passadas de vez (p). */
export function effectDuration(e: Pick<EffectRow, 'remaining_turns' | 'own_turns'>): { text: string; title: string } | null {
  if (e.own_turns) return { text: e.own_turns + 't', title: `Acaba em ${e.own_turns} ${e.own_turns === 1 ? 'turno' : 'turnos'} de quem carrega` }
  if (e.remaining_turns) return { text: e.remaining_turns + 'p', title: `Acaba em ${e.remaining_turns} ${e.remaining_turns === 1 ? 'passada' : 'passadas'} de vez` }
  return null
}

export function effectLabel(e: Pick<EffectRow, 'kind' | 'attribute' | 'amount' | 'label' | 'condition_id'>): { text: string; color: string } {
  if (e.kind === 'barreira') return { text: `Escudo ${e.amount}`, color: '#e5e7eb' }
  if (e.kind === 'condicao') {
    const c = CONDITIONS[e.condition_id as ConditionId]
    const color = c?.element ? elementInfo(c.element).colors[0] : c?.beneficial || e.condition_id === 'firmeza' ? '#34d399' : '#f87171'
    return { text: c?.name ?? CONTROL_NAME[e.condition_id ?? ''] ?? e.condition_id ?? 'Condição', color }
  }
  const up = e.kind === 'buff'
  return { text: e.label ?? `${ATTR_SHORT[e.attribute] ?? e.attribute} ${up ? '+' : '−'}${Math.abs(e.amount)}`, color: up ? '#34d399' : '#f87171' }
}

export const FxRow = memo(function FxRow({ fx, showEffects }: { fx: ParticipantFx | undefined; showEffects: boolean }) {
  if (!fx) return null
  const effects = showEffects ? fx.effects : []
  if (!fx.particles.size && !fx.marks.length && !effects.length) return null
  return (
    <div className="mt-1 flex max-w-[180px] flex-wrap items-center gap-1 short:max-w-[150px]">
      {[...fx.particles].map(([slug, n]) => {
        const info = elementInfo(slug)
        const Icon = info.icon
        return (
          <span key={'p' + slug} title={`Partículas de ${info.name}: ${n}`} className="flex items-center gap-0.5 rounded-full border bg-neutral-950 px-1 py-px font-body text-[11px] font-semibold tabular-nums" style={{ borderColor: info.colors[0], color: info.colors[0] }}>
            {Icon && <Icon size={11} />}{n}
          </span>
        )
      })}
      {fx.marks.map((el, i) => {
        const info = elementInfo(el)
        const Icon = info.icon
        return (
          <span key={'m' + el + i} title={`Marca de ${info.name} (pronta para reação)`} className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-dashed opacity-80" style={{ borderColor: info.colors[0], color: info.colors[0] }}>
            {Icon && <Icon size={10} />}
          </span>
        )
      })}
      {effects.map((e) => {
        const l = effectLabel(e)
        const d = effectDuration(e)
        return (
          <span key={e.id} title={d?.title} className="rounded-full bg-neutral-900 px-1.5 py-px font-body text-[11px]" style={{ color: l.color, boxShadow: `inset 0 0 0 1px ${l.color}55` }}>
            {l.text}{e.kind === 'condicao' && (e.stacks ?? 1) > 1 ? ` ×${e.stacks}` : ''}
            {d && <span className="ml-1 text-neutral-500">{d.text}</span>}
          </span>
        )
      })}
    </div>
  )
})
