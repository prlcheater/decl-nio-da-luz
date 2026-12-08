import { useState } from 'react'
import { abilityEffects, isAbilityReady } from '@/lib/abilityDefinition'
import { energyCost, isAbilityAvailable, type AbilityTier } from '@/lib/diceEngine'
import type { AbilityRow, CooldownRow, Target } from '@/lib/combatTypes'

/** Partículas acumuladas no alvo, por elemento (o que o "Executar" consome). */
export type ParticleChip = { element: string; name: string; count: number; colors: [string, string] }

function AbilityRowButton({ ability, cost, busy, estourar, onUse }: {
  ability: AbilityRow
  cost: number
  busy: boolean
  estourar: string | null
  onUse: (ability: AbilityRow | null, pontoVital: boolean, estourar: string | null) => void
}) {
  const [pv, setPv] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <button disabled={busy} onClick={() => onUse(ability, pv, estourar)} className="flex min-h-11 flex-1 items-center justify-between gap-3 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-left font-body text-sm text-neutral-200 transition-colors hover:border-neutral-500 disabled:opacity-50">
        <span>{ability.abilities.name}</span>
        <span className="text-xs text-neutral-500">{cost} PE</span>
      </button>
      <label title="Ponto vital" className="flex items-center gap-1 font-body text-[12px] text-neutral-500">
        <input type="checkbox" checked={pv} onChange={(e) => setPv(e.target.checked)} /> PV
      </label>
    </div>
  )
}

export default function VttActionPanel({ target, actorLabel, abilities, epCurrent, epMax, cooldowns, currentRound, busy, particles, basicAvailable, onUse, onClose }: {
  target: Target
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
  onUse: (ability: AbilityRow | null, pontoVital: boolean, estourar: string | null) => void
  onClose: () => void
}) {
  const hostileTarget = target.side === 'inimigo'
  const [estourar, setEstourar] = useState<string | null>(null)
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
    <div className="absolute inset-x-0 bottom-0 z-30 max-h-[62%] overflow-y-auto rounded-t-xl border-t border-neutral-700 bg-neutral-950/95 p-3 backdrop-blur sm:inset-x-auto sm:bottom-3 sm:right-3 sm:w-80 sm:rounded-xl sm:border short:bottom-1.5 short:right-1.5 short:max-h-[calc(100%-3.5rem)] short:w-72 short:p-2">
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

      <div className="mt-3 flex flex-col gap-2">
        {usable.map((a) => (
          <AbilityRowButton key={a.ability_id} ability={a} cost={energyCost(a.abilities.type as AbilityTier, epMax)} busy={busy} estourar={estourar} onUse={onUse} />
        ))}
        {usable.length === 0 && <p className="font-body text-sm text-neutral-500">Nenhuma habilidade disponível para {target.label}.</p>}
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
      </div>
      <p className="mt-2 font-body text-xs text-neutral-600">{usable.length} de {ready.length} prontas · {actorLabel}</p>
    </div>
  )
}