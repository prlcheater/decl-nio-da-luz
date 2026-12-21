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

/** Troca os retratos do resumo inteiro (lista, MVP e destaques). */
export function setPortraits(s: CombatSummary, of: (participantId: string) => string | null): CombatSummary {
  const put = (a: AllyStats): AllyStats => ({ ...a, portraitUrl: of(a.participantId) })
  return { ...s, allies: s.allies.map(put), mvp: s.mvp && put(s.mvp), highlights: s.highlights.map((h) => ({ ...h, ally: put(h.ally) })) }
}

/** 5.0.2: o histórico guarda só os números; os retratos vêm do elenco, pelo servidor. */
export async function withPortraits(id: string, s: CombatSummary, known: SummaryAlly[] = []): Promise<CombatSummary> {
  const { data } = await supabase.rpc('combat_metric_portraits', { p_id: id })
  const urls = new Map(known.map((a) => [a.participantId, a.portraitUrl] as const))
  for (const r of (data as { participant_id: string; portrait_url: string }[] | null) ?? []) urls.set(r.participant_id, r.portrait_url)
  return setPortraits(s, (pid) => urls.get(pid) ?? null)
}

/** O resumo que o mestre gravou ao encerrar: um só, igual para todos. null = não foi salvo. */
export async function loadSavedSummary(battleId: string, known: SummaryAlly[] = []): Promise<CombatSummary | null> {
  const { data } = await supabase.from('combat_metrics').select('summary').eq('id', battleId).maybeSingle()
  return data ? withPortraits(battleId, (data as { summary: CombatSummary }).summary, known) : null
}

/** Grava o combate nas Estatísticas (só o mestre). Devolve o motivo se falhar. */
export async function saveCombatMetrics(battleId: string, allies: SummaryAlly[], enemies: MetricEnemy[]): Promise<string | null> {
  const { data, error } = await supabase.from('battle_actions')
    .select('actor_participant_id, kind, round_number, result')
    .eq('battle_session_id', battleId)
    .order('created_at', { ascending: true })
  if (error) return error.message
  // Retrato fica de fora: pode ser uma imagem inteira em texto e pesaria no histórico.
  const summary = setPortraits(summarizeCombat((data as SummaryAction[] | null) ?? [], allies), () => null)
  const { error: saveError } = await supabase.from('combat_metrics')
    .upsert({ id: battleId, ended_at: new Date().toISOString(), result: combatResult(allies, enemies), enemies, summary })
  return saveError?.message ?? null
}
