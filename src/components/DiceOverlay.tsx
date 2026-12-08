import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/lib/AuthContext'
import { subscribeLocalRolls, subscribeRemoteRolls, type RollRecord } from '@/lib/diceFeed'

const loadResult = () => import('@/components/DiceResult')
const DiceResult = lazy(loadResult)

// Contagem do número (1,3 s, em DiceResult) + tempo que o resultado fica na tela.
const VISIBLE_MS = 1300 + 3000

// Fica montado no App: mostra o resultado de quem rola na mesa (inclusive o mestre).
// Só escuta (e só baixa o visual) quando há alguém logado: visitante não abre canal.
export function DiceFeedHost() {
  const { session } = useAuth()
  const loggedIn = !!session
  const [roll, setRoll] = useState<RollRecord | null>(null)
  const seen = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!loggedIn) return
    void loadResult()
    function show(r: RollRecord) {
      if (!r || seen.current.has(r.id)) return
      seen.current.add(r.id)
      if (seen.current.size > 80) seen.current = new Set([r.id])
      setRoll(r)
    }
    const offLocal = subscribeLocalRolls(show)
    const offRemote = subscribeRemoteRolls(show)
    return () => { offLocal(); offRemote() }
  }, [loggedIn])

  useEffect(() => {
    if (!roll) return
    const timer = setTimeout(() => setRoll(null), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [roll])

  if (!roll) return null
  return (
    <Suspense fallback={null}>
      <DiceResult key={roll.id} roll={roll} />
    </Suspense>
  )
}
