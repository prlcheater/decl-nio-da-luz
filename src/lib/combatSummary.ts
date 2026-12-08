import type { ActionEffect } from '@/lib/combatTypes'

/** Linha de `battle_actions` usada no resumo. */
export type SummaryAction = {
  actor_participant_id: string | null
  kind: 'ability' | 'turn'
  round_number: number
  result: { effects?: ActionEffect[]; ticks?: ActionEffect[] } | null
}

/** Aliado como estava ao fim do combate (retrato e PV vêm do VTT). */
export type SummaryAlly = { participantId: string; name: string; portraitUrl: string | null; hpCurrent: number }

export type AllyStats = SummaryAlly & {
  damage: number
  biggestHit: number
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

// Pontos do MVP: dano conta 1, cura conta 1,5 (salvar vale mais que bater) e o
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

  for (const action of actions) {
    rounds = Math.max(rounds, action.round_number)
    const actor = action.actor_participant_id ? stats.get(action.actor_participant_id) : undefined
    if (action.kind === 'turn') {
      if (actor) actor.turns += 1
      // Dano contínuo do turno: conta como recebido; a origem não fica no log.
      walk(action.result?.ticks, (e) => {
        const target = stats.get(e.target)
        if (target) target.taken += e.hp_loss ?? 0
      })
      continue
    }
    let hit = 0
    walk(action.result?.effects, (e) => {
      const loss = e.hp_loss ?? 0
      const target = stats.get(e.target)
      if (target) target.taken += loss
      else hit += loss // só dano em quem não é aliado conta como causado
      if (actor && target && (e.healed ?? 0) > 0) actor.healing += e.healed ?? 0
    })
    if (actor && hit > 0) {
      actor.damage += hit
      actor.biggestHit = Math.max(actor.biggestHit, hit)
      teamDamage += hit
    }
  }

  const list = [...stats.values()]
  for (const s of list) {
    s.damagePerTurn = s.turns > 0 ? Math.round(s.damage / s.turns) : s.damage
    s.score = Math.round(s.damage * MVP_WEIGHTS.damage + s.healing * MVP_WEIGHTS.healing + (s.survived ? s.taken * MVP_WEIGHTS.takenIfSurvived : 0))
  }
  list.sort((a, b) => b.score - a.score || b.damage - a.damage)

  const best = (value: (s: AllyStats) => number, pool = list) =>
    pool.reduce<AllyStats | null>((top, s) => (value(s) > 0 && (!top || value(s) > value(top)) ? s : top), null)

  const highlights: Highlight[] = []
  const dmg = best((s) => s.damage)
  if (dmg) highlights.push({ key: 'dano', title: 'Maior dano', hint: 'dano total no combate', ally: dmg, value: dmg.damage })
  const hit = best((s) => s.biggestHit)
  if (hit) highlights.push({ key: 'golpe', title: 'Maior golpe', hint: 'num único ataque', ally: hit, value: hit.biggestHit })
  const healer = best((s) => s.healing)
  if (healer) highlights.push({ key: 'suporte', title: 'Suporte', hint: 'vida curada', ally: healer, value: healer.healing })
  else {
    const survivors = list.filter((s) => s.survived)
    const wall = best((s) => s.taken, survivors.length ? survivors : list)
    if (wall) highlights.push({ key: 'muralha', title: 'Muralha', hint: 'dano aguentado', ally: wall, value: wall.taken })
  }

  return { rounds, teamDamage, allies: list, mvp: list[0] && list[0].score > 0 ? list[0] : null, highlights }
}
