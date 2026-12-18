import { describe, expect, it } from 'vitest'
import { summarizeCombat, type SummaryAction, type SummaryAlly } from './combatSummary'

const allies: SummaryAlly[] = [
  { participantId: 'a', name: 'Veigas', portraitUrl: null, hpCurrent: 300 },
  { participantId: 'b', name: 'Lira', portraitUrl: null, hpCurrent: 0 },
]
const dano = (target: string, hp_loss: number) => ({ kind: 'dano' as const, target, target_name: target, hp_loss })

describe('summarizeCombat', () => {
  const actions: SummaryAction[] = [
    { actor_participant_id: 'a', kind: 'ability', round_number: 1, result: { effects: [dano('e1', 30), dano('e1', 12)] } },
    { actor_participant_id: 'a', kind: 'turn', round_number: 1, result: { ticks: [] } },
    { actor_participant_id: 'e1', kind: 'ability', round_number: 1, result: { effects: [dano('a', 50)] } },
    { actor_participant_id: 'b', kind: 'ability', round_number: 2, result: { effects: [{ ...dano('e1', 60), reaction: { name: 'Sobrecarga' as never, consumed: 'x', element: 'x', secondary: [dano('e2', 20)] } }] } },
    { actor_participant_id: 'b', kind: 'turn', round_number: 2, result: { ticks: [dano('b', 15)] } },
    { actor_participant_id: 'a', kind: 'ability', round_number: 2, result: { effects: [{ kind: 'cura', target: 'b', target_name: 'Lira', healed: 40 }] } },
  ]
  const s = summarizeCombat(actions, allies)
  const byName = Object.fromEntries(s.allies.map((x) => [x.name, x]))

  it('soma dano por ação (inclui reação) e o maior golpe', () => {
    expect(byName.Veigas.damage).toBe(42)
    expect(byName.Lira.damage).toBe(80)
    expect(byName.Lira.biggestHit).toBe(80)
    expect(s.teamDamage).toBe(122)
    expect(s.rounds).toBe(2)
  })

  it('conta dano recebido (ataques e ticks), cura e turnos', () => {
    expect(byName.Veigas.taken).toBe(50)
    expect(byName.Lira.taken).toBe(15)
    expect(byName.Veigas.healing).toBe(40)
    expect(byName.Veigas.turns).toBe(1)
    expect(byName.Veigas.damagePerTurn).toBe(42)
  })

  it('MVP pesa cura e dano aguentado de quem sobreviveu', () => {
    // Veigas: 42 + 40*1,5 + 50*0,5 = 127; Lira (caiu): 80
    expect(byName.Veigas.score).toBe(127)
    expect(s.mvp?.name).toBe('Veigas')
    expect(s.highlights.map((h) => h.key)).toEqual(['dano', 'golpe', 'suporte'])
  })

  it('5.0.2: invocação, dano por turno, escudo e excesso do golpe final', () => {
    const r = summarizeCombat([
      { actor_participant_id: 's1', kind: 'ability', round_number: 1, result: { summoner: 'a', effects: [dano('e1', 25)] } },
      { actor_participant_id: 'e1', kind: 'turn', round_number: 1, result: { ticks: [{ ...dano('e1', 40), source: 'b' }, { target: 'b', target_name: 'Lira', healed: 20, source: 'b' }] } },
      { actor_participant_id: 'e1', kind: 'ability', round_number: 1, result: { effects: [{ ...dano('a', 10), absorbed: 30, barrier_source: 'b' }] } },
      { actor_participant_id: 'a', kind: 'ability', round_number: 2, result: { effects: [{ ...dano('e1', 500), hp_before: 35 }] } },
    ], allies)
    const [v, l] = ['Veigas', 'Lira'].map((n) => r.allies.find((x) => x.name === n)!)
    expect([v.damage, v.biggestHit, v.taken]).toEqual([60, 500, 10])
    expect([l.damage, l.healing]).toEqual([40, 50])
    expect(r.teamDamage).toBe(100)
    expect([v.score, l.score]).toEqual([65, 115])
  })

  it('empate sai sempre na mesma ordem', () => {
    const tie: SummaryAction[] = ['a', 'b'].map((id) => ({ actor_participant_id: id, kind: 'ability', round_number: 1, result: { effects: [dano('e1', 10)] } }))
    expect(summarizeCombat(tie, allies).mvp?.name).toBe('Lira')
    expect(summarizeCombat([...tie].reverse(), [...allies].reverse()).mvp?.name).toBe('Lira')
  })

  it('sem cura, o terceiro destaque é a Muralha; sem ações, não há MVP', () => {
    const noHeal = summarizeCombat(actions.slice(0, 5), allies)
    expect(noHeal.highlights.at(-1)?.key).toBe('muralha')
    expect(noHeal.highlights.at(-1)?.ally.name).toBe('Veigas')
    expect(summarizeCombat([], allies).mvp).toBeNull()
  })
})
