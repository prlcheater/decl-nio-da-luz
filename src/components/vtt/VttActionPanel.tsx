import { useState } from 'react'
import { Crosshair, Lock } from 'lucide-react'
import { GameIcon, SUMMON_ICON, abilityElement } from '@/lib/abilityIcons'
import { abilityEffects, isAbilityReady } from '@/lib/abilityDefinition'
import { energyCost, isAbilityAvailable, type AbilityTier } from '@/lib/diceEngine'
import type { AbilityRow, CooldownRow, Target } from '@/lib/combatTypes'
import HudCorners from '@/components/HudCorners'

/** Partículas acumuladas no alvo, por elemento (o que o "Executar" consome). */
export type ParticleChip = { element: string; name: string; count: number; colors: [string, string] }

/** Habilidade em linha (2.9): ícone com o gradiente do elemento, nome curto e custo.
 *  Fora de alcance (alvo errado, sem PE ou em recarga) fica apagada, com o motivo no título. */
function AbilityTile({ ability, cost, busy, blocked, onUse }: { ability: AbilityRow; cost: number; busy: boolean; blocked: string | null; onUse: () => void }) {
  const kind = ability.abilities.definition?.effects[0]?.kind ?? ability.abilities.tipo_efeito
  return (
    <button disabled={busy || !!blocked} onClick={onUse} title={ability.abilities.name + (blocked ? ' · ' + blocked : '')}
      className="vtt-round group relative flex w-[72px] shrink-0 flex-col items-center gap-1 rounded-[3px] border border-white/10 bg-white/[0.03] px-1 py-1.5 text-center transition-colors hover:border-white/40 active:scale-[0.97] disabled:opacity-35 short:w-[60px] short:py-1">
      <GameIcon icon={ability.abilities.icon} element={abilityElement(ability.abilities.definition)} kind={kind} />
      <span className="w-full truncate font-body text-[11px] leading-tight text-neutral-200">{ability.abilities.name}</span>
      <span className="font-body text-[11px] tabular-nums text-sky-300/80">{cost} PE</span>
      {(blocked === 'incapacitado' || blocked?.includes('Suprema')) && <Lock size={14} className="absolute right-1 top-1 text-red-500" aria-label="Bloqueado" />}
    </button>
  )
}

/** 2.8: invocação de quem está na vez, com o ataque padrão ainda disponível ou não. */
export type SummonChip = { id: string; name: string; tier: string; available: boolean }

export default function VttActionPanel({ target, actorSide = 'aliado', actorLabel, abilities, epCurrent, epMax, cooldowns, currentRound, busy, particles, basicAvailable, summons = [], onSummonAttack, onUse, onClose, locked = null, reaction = false, vitalUsed = false, supremaUsed = false, costMult = 1 }: {
  target: Target
  /** Lado de quem age: o alvo é hostil quando está do outro lado (inimigo atacando elementalista também). */
  actorSide?: 'aliado' | 'inimigo'
  actorLabel: string
  abilities: AbilityRow[]
  epCurrent: number
  /** 3.1: controle no ator — 'acao' (incapacitado) trava tudo; 'habilidade' (silenciado) deixa o básico. */
  locked?: 'acao' | 'habilidade' | null
  /** 4.7: agindo numa reação (1 básico + 1 habilidade, sem Suprema). */
  reaction?: boolean
  /** 4.9: ponto vital e Suprema valem uma vez por rodada; Sobrecarga encarece. */
  vitalUsed?: boolean
  supremaUsed?: boolean
  costMult?: number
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
  const costOf = (a: AbilityRow) => Math.round(energyCost(a.abilities.type as AbilityTier, epMax) * costMult)
  const vital = pontoVital && !vitalUsed
  const ready = abilities.filter((a) => isAbilityReady(a.abilities))
  // Todas as habilidades prontas aparecem (ataque e apoio); as que não servem agora ficam apagadas.
  const blockedReason = (a: AbilityRow): string | null => {
    const tier = a.abilities.type as AbilityTier
    const effects = abilityEffects(a.abilities)
    const fits = hostileTarget ? effects.some((e) => e.target === 'enemy') : effects.some((e) => e.target === 'ally' || e.target === 'self')
    if (locked === 'acao') return 'incapacitado'
    if (locked === 'habilidade') return 'silenciado'
    if (reaction && tier === 'suprema') return 'Suprema não entra na reação'
    if (supremaUsed && tier === 'suprema') return 'uma Suprema por rodada'
    if (!fits) return hostileTarget ? 'só em aliados' : 'só em adversários'
    if (costOf(a) > epCurrent) return 'sem energia'
    const cd = cooldowns.find((c) => c.ability_id === a.ability_id)
    if (!isAbilityAvailable({ tier, lastUsedRound: cd ? cd.last_used_round : null, currentRound })) return 'em recarga'
    return null
  }
  const usable = ready.filter((a) => !blockedReason(a))
  const totalParticles = particles.reduce((sum, p) => sum + p.count, 0)

  return (
    <div className="vtt-action-card relative flex min-w-0 max-w-full items-stretch gap-3 rounded-[3px] border border-white/10 bg-black/50 p-2.5 short:gap-2 short:p-1.5">
      <HudCorners color="rgba(255,255,255,0.55)" />
      {/* Alvo e quem age */}
      <div className="flex w-28 shrink-0 flex-col justify-between gap-1 short:w-24">
        <div className="min-w-0">
          <p className="font-body text-[11px] uppercase tracking-[0.14em] text-neutral-500">{reaction ? 'Reação · ' : ''}{hostileTarget ? 'Atacar' : 'Apoiar'}</p>
          <p className="truncate font-title text-sm text-white">{target.label}</p>
        </div>
        <p className="truncate font-body text-[11px] text-neutral-500">{usable.length}/{ready.length} prontas · {actorLabel}</p>
        <button onClick={onClose} className="vtt-round self-start font-body text-[11px] uppercase tracking-wider text-neutral-400 hover:text-white">Fechar</button>
      </div>

      {/* Habilidades em linha (rola para o lado se forem muitas) */}
      <div className="flex min-w-0 items-stretch gap-1.5 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        {ready.length > 0
          ? ready.map((a) => (
            <AbilityTile key={a.ability_id} ability={a} cost={costOf(a)} busy={busy} blocked={blockedReason(a)} onUse={() => onUse(a, vital, estourar)} />
          ))
          : <p className="self-center whitespace-nowrap font-body text-xs text-neutral-500">Sem habilidades prontas.</p>}
      </div>

      {/* Ações rápidas */}
      {hostileTarget && (
        <div className="flex w-40 shrink-0 flex-col justify-center gap-1.5 short:w-36 short:gap-1">
          <button
            disabled={busy || !basicAvailable}
            onClick={() => onUse(null, false, estourar)}
            className="vtt-round flex items-center justify-between gap-2 rounded-[3px] border border-violet-400/50 bg-violet-500/10 px-2.5 py-1.5 text-left font-body text-xs text-violet-100 transition-colors hover:border-violet-300 disabled:opacity-40"
          >
            <span className="whitespace-nowrap">Ataque básico</span>
            {locked === 'acao' ? <Lock size={13} className="text-red-500" aria-label="Bloqueado" /> : <span className="whitespace-nowrap text-[11px] text-neutral-400">{basicAvailable ? '0 PE' : 'usado'}</span>}
          </button>
          {usable.length > 0 && (
            <button type="button" onClick={() => setPontoVital((v) => !v)} disabled={vitalUsed} aria-pressed={vital} title={vitalUsed ? 'Ponto vital já usado nesta rodada' : 'Ponto vital: dobra o dano da próxima habilidade (1 por rodada)'}
              className={'vtt-round flex items-center justify-center gap-1.5 rounded-[3px] border px-2 py-1 font-body text-[11px] transition-colors disabled:opacity-40 ' + (vital ? 'border-amber-300 text-amber-200' : 'border-white/15 text-neutral-400 hover:text-white')}>
              <Crosshair size={12} /> Ponto vital{vitalUsed ? ' usado' : vital ? ' ligado' : ''}
            </button>
          )}
          {summons.map((s) => {
            const meta = SUMMON_ICON[s.tier] ?? SUMMON_ICON.comum
            return (
              <button key={s.id} disabled={busy || !s.available} onClick={() => onSummonAttack?.(s.id)} title={s.available ? 'Ataque da invocação' : 'Já atacou'}
                className="vtt-round flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-left font-body text-[11px] transition-colors disabled:opacity-40"
                style={{ borderColor: meta.color + '80', color: meta.color }}>
                <meta.Icon size={13} aria-hidden /><span className="truncate text-neutral-100">{s.name}</span>
              </button>
            )
          })}
          {totalParticles > 0 && (
            <div className="flex flex-wrap gap-1" title="Executar partículas junto com a ação">
              {particles.map((p) => (
                <button key={p.element} type="button" onClick={() => setEstourar((v) => (v === p.element ? null : p.element))} aria-pressed={estourar === p.element}
                  className="vtt-round rounded-[3px] border px-1.5 py-px font-body text-[11px] transition-colors"
                  style={estourar === p.element
                    ? { borderColor: 'transparent', backgroundImage: `linear-gradient(90deg, ${p.colors[0]}, ${p.colors[1]})`, color: '#0a0a0a' }
                    : { borderColor: p.colors[0], color: p.colors[0] }}>
                  Executar {p.name} ({p.count})
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}