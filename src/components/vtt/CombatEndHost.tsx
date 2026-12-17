import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { summarizeCombat, type CombatSummary, type SummaryAction, type SummaryAlly } from '@/lib/combatSummary'
import VttSummary from '@/components/vtt/VttSummary'

// 3.5: quando o mestre encerra o combate, o resumo (MVP e destaques) abre para
// todos os logados em qualquer página, com o fundo borrado. Na mesa (/player/vtt)
// o próprio VTT já mostra o resumo, então aqui não repete.
export default function CombatEndHost() {
  const { session } = useAuth()
  const { pathname } = useLocation()
  const pathRef = useRef(pathname)
  pathRef.current = pathname
  const [summary, setSummary] = useState<CombatSummary | 'loading' | null>(null)
  const seen = useRef(new Set<string>())
  const loggedIn = !!session

  useEffect(() => {
    if (!loggedIn) return
    const ch = supabase.channel('combat-end')
    ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'battle_sessions' }, (p) => {
      const row = p.new as { id: string; status: string }
      if (row.status !== 'ended' || seen.current.has(row.id) || pathRef.current.startsWith('/player/vtt')) return
      seen.current.add(row.id)
      setSummary('loading')
      void (async () => {
        const [{ data: parts }, { data: actions }] = await Promise.all([
          supabase.from('battle_participants').select('id, name, side, character_id, summoner_participant_id, characters(portrait_url, hp_current)').eq('battle_session_id', row.id),
          supabase.from('battle_actions').select('actor_participant_id, kind, round_number, result').eq('battle_session_id', row.id).order('created_at', { ascending: true }),
        ])
        type Part = { id: string; name: string; side: string; character_id: string | null; summoner_participant_id: string | null; characters: { portrait_url: string | null; hp_current: number } | null }
        const allies: SummaryAlly[] = ((parts as unknown as Part[] | null) ?? [])
          .filter((x) => x.side === 'aliado' && !x.summoner_participant_id && x.character_id)
          .map((x) => ({ participantId: x.id, name: x.name, portraitUrl: x.characters?.portrait_url ?? null, hpCurrent: x.characters?.hp_current ?? 0 }))
        setSummary(summarizeCombat((actions as SummaryAction[] | null) ?? [], allies))
      })()
    }).subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [loggedIn])

  if (!summary) return null
  return <VttSummary summary={summary} onClose={() => setSummary(null)} />
}
