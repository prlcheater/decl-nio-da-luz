import type { ActionEffect } from '@/lib/combatTypes'

/** Linha de `battle_actions` usada no resumo. */
export type SummaryAction = {
  actor_participant_id: string | null
  kind: 'ability' | 'turn'
  round_number: number
  result: { effects?: ActionEffect[]; ticks?: ActionEffect[]; /** Ataque de invocação: o dono. */ summoner?: string } | null
}

/** Aliado como estava ao fim do combate (retrato e PV vêm do VTT). */
export type SummaryAlly = { participantId: string; name: string; portraitUrl: string | null; hpCurrent: number }

export type AllyStats = SummaryAlly & {
  damage: number
  biggestHit: number
  /** Vida curada + dano que os escudos desta pessoa seguraram. */
  healing: number
  taken: number
  turns: number
  damagePerTurn: number
  survived: boolean
  score: number
}

export type Highlight = { key: 'dano' | 'golpe' | 'muralha' | 'suporte'; title: string; hint: string; ally: AllyStats; value: number }

export type CombatSummary = {
  rounds: number
  teamDamage: number
  allies: AllyStats[]
  mvp: AllyStats | null
  highlights: Highlight[]
}

// Pontos do MVP: dano conta 1, cura e escudo contam 1,5 (salvar vale mais que bater) e o
// dano aguentado conta 0,5 para quem terminou de pé (segurar a linha também ganha).
export const MVP_WEIGHTS = { damage: 1, healing: 1.5, takenIfSurvived: 0.5 }

function walk(list: ActionEffect[] | undefined, visit: (e: ActionEffect) => void) {
  for (const e of list ?? []) {
    visit(e)
    if (e.reaction?.secondary?.length) walk(e.reaction.secondary, visit)
  }
}

export function summarizeCombat(actions: SummaryAction[], allies: SummaryAlly[]): CombatSummary {
  const stats = new Map<string, AllyStats>(allies.map((a) => [a.participantId, {
    ...a, damage: 0, biggestHit: 0, healing: 0, taken: 0, turns: 0, damagePerTurn: 0, survived: a.hpCurrent > 0, score: 0,
  }]))
  let rounds = 0
  let teamDamage = 0

  // Só conta a vida que o alvo tinha: o excesso do golpe final não vira ponto.
  const real = (e: ActionEffect) => Math.min(e.hp_loss ?? 0, e.hp_before ?? Infinity)
  const deal = (who: AllyStats | undefined, amount: number) => {
    if (!who || amount <= 0) return
    who.damage += amount
    teamDamage += amount
  }
  const common = (e: ActionEffect) => {
    const target = stats.get(e.target)
    if (target) target.taken += real(e)
    const shield = e.barrier_source ? stats.get(e.barrier_source) : undefined
    if (shield) shield.healing += e.absorbed ?? 0
    return target
  }

  for (const action of actions) {
    rounds = Math.max(rounds, action.round_number)
    // O ataque da invocação é mérito do dono.
    const actorId = action.result?.summoner ?? action.actor_participant_id
    const actor = actorId ? stats.get(actorId) : undefined
    if (action.kind === 'turn') {
      if (actor) actor.turns += 1
      // Dano e cura por turno: mérito de quem aplicou (5.0.2).
      walk(action.result?.ticks, (e) => {
        const target = common(e)
        const source = e.source ? stats.get(e.source) : undefined
        if (!target) deal(source, real(e))
        if (source) source.healing += e.healed ?? 0
      })
      continue
    }
    let hit = 0
    walk(action.result?.effects, (e) => {
      if (!common(e)) { // só dano em quem não é aliado conta como causado
        deal(actor, real(e))
        hit += e.hp_loss ?? 0
      }
      if (actor) actor.healing += e.healed ?? 0
    })
    if (actor) actor.biggestHit = Math.max(actor.biggestHit, hit)
  }

  const list = [...stats.values()]
  for (const s of list) {
    s.damagePerTurn = s.turns > 0 ? Math.round(s.damage / s.turns) : s.damage
    s.score = Math.round(s.damage * MVP_WEIGHTS.damage + s.healing * MVP_WEIGHTS.healing + (s.survived ? s.taken * MVP_WEIGHTS.takenIfSurvived : 0))
  }
  list.sort((a, b) => b.score - a.score || b.damage - a.damage || a.name.localeCompare(b.name) || (a.participantId < b.participantId ? -1 : 1))

  const best = (value: (s: AllyStats) => number, pool = list) =>
    pool.reduce<AllyStats | null>((top, s) => (value(s) > 0 && (!top || value(s) > value(top)) ? s : top), null)

  const highlights: Highlight[] = []
  const dmg = best((s) => s.damage)
  if (dmg) highlights.push({ key: 'dano', title: 'Maior dano', hint: 'dano total no combate', ally: dmg, value: dmg.damage })
  const hit = best((s) => s.biggestHit)
  if (hit) highlights.push({ key: 'golpe', title: 'Maior golpe', hint: 'num único ataque', ally: hit, value: hit.biggestHit })
  const healer = best((s) => s.healing)
  if (healer) highlights.push({ key: 'suporte', title: 'Suporte', hint: 'cura e escudo', ally: healer, value: healer.healing })
  else {
    const survivors = list.filter((s) => s.survived)
    const wall = best((s) => s.taken, survivors.length ? survivors : list)
    if (wall) highlights.push({ key: 'muralha', title: 'Muralha', hint: 'dano aguentado', ally: wall, value: wall.taken })
  }

  return { rounds, teamDamage, allies: list, mvp: list[0] && list[0].score > 0 ? list[0] : null, highlights }
}
