import { supabase } from '@/lib/supabase'
import { summarizeCombat, type AllyStats, type CombatSummary, type SummaryAction, type SummaryAlly } from '@/lib/combatSummary'

export type CombatResult = 'vitoria' | 'derrota' | 'encerrado'
export type MetricEnemy = { name: string; tier: string | null; hp: number; hpMax: number }
export type CombatMetric = { id: string; ended_at: string; result: CombatResult; enemies: MetricEnemy[]; summary: CombatSummary }

/** Vitória: todos os inimigos caíram. Derrota: todo o grupo caiu. Fora disso, o mestre encerrou antes. */
export function combatResult(allies: { hpCurrent: number }[], enemies: { hp: number }[]): CombatResult {
  if (enemies.length && enemies.every((e) => e.hp <= 0)) return 'vitoria'
  if (allies.length && allies.every((a) => a.hpCurrent <= 0)) return 'derrota'
  return 'encerrado'
}

/** Retratos ficam de fora: podem ser imagens inteiras em texto e pesariam no histórico. */
function withoutPortraits(s: CombatSummary): CombatSummary {
  const bare = (a: AllyStats): AllyStats => ({ ...a, portraitUrl: null })
  return { ...s, allies: s.allies.map(bare), mvp: s.mvp && bare(s.mvp), highlights: s.highlights.map((h) => ({ ...h, ally: bare(h.ally) })) }
}

/** Grava o combate nas Métricas (só o mestre). Devolve o motivo se falhar. */
export async function saveCombatMetrics(battleId: string, allies: SummaryAlly[], enemies: MetricEnemy[]): Promise<string | null> {
  const { data, error } = await supabase.from('battle_actions')
    .select('actor_participant_id, kind, round_number, result')
    .eq('battle_session_id', battleId)
    .order('created_at', { ascending: true })
  if (error) return error.message
  const summary = withoutPortraits(summarizeCombat((data as SummaryAction[] | null) ?? [], allies))
  const { error: saveError } = await supabase.from('combat_metrics')
    .upsert({ id: battleId, ended_at: new Date().toISOString(), result: combatResult(allies, enemies), enemies, summary })
  return saveError?.message ?? null
}
