import { useState } from 'react'
import { Crosshair } from 'lucide-react'
import { GameIcon, SUMMON_ICON, abilityElement } from '@/lib/abilityIcons'
import { abilityEffects, isAbilityReady } from '@/lib/abilityDefinition'
import { energyCost, isAbilityAvailable, type AbilityTier } from '@/lib/diceEngine'
import type { AbilityRow, CooldownRow, Target } from '@/lib/combatTypes'

/** Partículas acumuladas no alvo, por elemento (o que o "Executar" consome). */
export type ParticleChip = { element: string; name: string; count: number; colors: [string, string] }

/** Botão de habilidade em grade: ícone com o gradiente do elemento, nome curto e custo. */
function AbilityTile({ ability, cost, busy, onUse }: { ability: AbilityRow; cost: number; busy: boolean; onUse: () => void }) {
  const kind = ability.abilities.definition?.effects[0]?.kind ?? ability.abilities.tipo_efeito
  return (
    <button disabled={busy} onClick={onUse} title={ability.abilities.name}
      className="group flex min-w-0 flex-col items-center gap-1 rounded-xl border border-neutral-800 bg-neutral-900/70 p-2 text-center transition-colors hover:border-neutral-500 active:scale-[0.97] disabled:opacity-50">
      <GameIcon icon={ability.abilities.icon} element={abilityElement(ability.abilities.definition)} kind={kind} />
      <span className="w-full truncate font-body text-[11px] leading-tight text-neutral-200">{ability.abilities.name}</span>
      <span className="font-body text-[10px] tabular-nums text-sky-300/80">{cost} PE</span>
    </button>
  )
}

/** 2.8: invocação de quem está na vez, com o ataque padrão ainda disponível ou não. */
export type SummonChip = { id: string; name: string; tier: string; available: boolean }

export default function VttActionPanel({ target, actorSide = 'aliado', actorLabel, abilities, epCurrent, epMax, cooldowns, currentRound, busy, particles, basicAvailable, summons = [], onSummonAttack, onUse, onClose }: {
  target: Target
  /** Lado de quem age: o alvo é hostil quando está do outro lado (inimigo atacando elementalista também). */
  actorSide?: 'aliado' | 'inimigo'
  actorLabel: string
  abilities: AbilityRow[]
  epCurrent: number
  epMax: number
  cooldowns: CooldownRow[]
  currentRound: number
  busy: boolean
  particles: ParticleChip[]
  /** Ataque básico ainda não usado neste turno (o servidor também confere). */
  basicAvailable: boolean
  summons?: SummonChip[]
  onSummonAttack?: (summonId: string) => void
  onUse: (ability: AbilityRow | null, pontoVital: boolean, estourar: string | null) => void
  onClose: () => void
}) {
  const hostileTarget = target.side !== actorSide
  const [estourar, setEstourar] = useState<string | null>(null)
  const [pontoVital, setPontoVital] = useState(false)
  const ready = abilities.filter((a) => isAbilityReady(a.abilities))
  const usable = ready.filter((a) => {
    const tier = a.abilities.type as AbilityTier
    if (energyCost(tier, epMax) > epCurrent) return false
    const cd = cooldowns.find((c) => c.ability_id === a.ability_id)
    if (!isAbilityAvailable({ tier, lastUsedRound: cd ? cd.last_used_round : null, currentRound })) return false
    const effects = abilityEffects(a.abilities)
    return hostileTarget ? effects.some((e) => e.target === 'enemy') : effects.some((e) => e.target === 'ally' || e.target === 'self')
  })
  const totalParticles = particles.reduce((sum, p) => sum + p.count, 0)

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 max-h-[62%] overflow-y-auto rounded-t-xl border-t border-neutral-700 bg-neutral-950/95 p-3 sm:inset-x-auto sm:bottom-3 sm:right-3 sm:w-80 sm:rounded-xl sm:border short:bottom-1.5 short:right-1.5 short:max-h-[calc(100%-3.5rem)] short:w-72 short:p-2">
      <div className="flex items-center justify-between">
        <p className="font-body text-xs uppercase tracking-wide text-neutral-400">{hostileTarget ? 'Atacar' : 'Apoiar'} {target.label}</p>
        <button onClick={onClose} className="font-body text-xs text-neutral-500 hover:text-white">Fechar</button>
      </div>

      {hostileTarget && totalParticles > 0 && (
        <div className="mt-2 rounded-lg border border-neutral-700/70 bg-neutral-900/60 p-2">
          <p className="font-body text-[12px] uppercase tracking-wide text-neutral-400">Executar partículas</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setEstourar(null)}
              aria-pressed={estourar === null}
              className={'rounded-full border px-2 py-0.5 font-body text-[12px] ' + (estourar === null ? 'border-white bg-white text-neutral-950' : 'border-neutral-700 text-neutral-400 hover:text-white')}
            >
              Nenhuma
            </button>
            {particles.map((p) => (
              <button
                key={p.element}
                type="button"
                onClick={() => setEstourar(p.element)}
                aria-pressed={estourar === p.element}
                className="rounded-full border px-2 py-0.5 font-body text-[12px] transition-colors"
                style={estourar === p.element
                  ? { borderColor: 'transparent', backgroundImage: `linear-gradient(90deg, ${p.colors[0]}, ${p.colors[1]})`, color: '#0a0a0a' }
                  : { borderColor: p.colors[0], color: p.colors[0] }}
              >
                {p.name} ({p.count})
              </button>
            ))}
          </div>
        </div>
      )}

      {usable.length > 0 ? (
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {usable.map((a) => (
            <AbilityTile key={a.ability_id} ability={a} cost={energyCost(a.abilities.type as AbilityTier, epMax)} busy={busy} onUse={() => onUse(a, pontoVital, estourar)} />
          ))}
        </div>
      ) : <p className="mt-3 font-body text-sm text-neutral-500">Nenhuma habilidade disponível para {target.label}.</p>}
      <div className="mt-2 flex flex-col gap-2">
        {hostileTarget && usable.length > 0 && (
          <button type="button" onClick={() => setPontoVital((v) => !v)} aria-pressed={pontoVital} title="Ponto vital: dobra o dano da próxima habilidade"
            className={'flex items-center justify-center gap-1.5 rounded-full border px-3 py-1 font-body text-[12px] transition-colors ' + (pontoVital ? 'border-amber-300 text-amber-200' : 'border-neutral-700 text-neutral-400 hover:text-white')}>
            <Crosshair size={13} /> Ponto vital {pontoVital ? 'ligado' : ''}
          </button>
        )}
        {hostileTarget && (
          <button
            disabled={busy || !basicAvailable}
            onClick={() => onUse(null, false, estourar)}
            className="flex min-h-11 items-center justify-between gap-3 rounded border border-violet-500/50 bg-neutral-900 px-3 py-2 text-left font-body text-sm text-violet-200 transition-colors hover:border-violet-400 disabled:opacity-50"
          >
            <span>Ataque básico</span>
            <span className="text-xs text-neutral-500">{basicAvailable ? '0 PE' : 'usado neste turno'}</span>
          </button>
        )}
        {hostileTarget && summons.map((s) => {
          const meta = SUMMON_ICON[s.tier] ?? SUMMON_ICON.comum
          return (
            <button key={s.id} disabled={busy || !s.available} onClick={() => onSummonAttack?.(s.id)}
              className="flex min-h-11 items-center justify-between gap-3 rounded border bg-neutral-900 px-3 py-2 text-left font-body text-sm transition-colors disabled:opacity-50"
              style={{ borderColor: meta.color + '80', color: meta.color }}>
              <span className="flex items-center gap-2"><meta.Icon size={18} aria-hidden /><span className="text-neutral-100">Ataque: {s.name}</span></span>
              <span className="text-xs text-neutral-500">{s.available ? 'invocação' : 'já atacou'}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 font-body text-xs text-neutral-600">{usable.length} de {ready.length} prontas · {actorLabel}</p>
    </div>
  )
}