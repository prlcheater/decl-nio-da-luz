import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { loadSavedSummary } from '@/lib/combatMetrics'
import type { CombatSummary } from '@/lib/combatSummary'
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
      // 5.0.2: lê o resultado que o mestre gravou. Sem ele, não mostra um MVP calculado por conta própria.
      void loadSavedSummary(row.id).then(setSummary, () => setSummary(null))
    }).subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [loggedIn])

  if (!summary) return null
  return <VttSummary summary={summary} onClose={() => setSummary(null)} />
}
