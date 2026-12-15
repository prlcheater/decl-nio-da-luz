import { useEffect, useState } from 'react'
import { Clapperboard, X } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { listenCinema, type CinemaInvite } from '@/lib/cinema'
import HudCorners from '@/components/HudCorners'
import { LiveViewer } from './LiveSession'

/** Pedido para entrar na sessão ao vivo (vem da página de Cinemáticas). */
export const CINEMA_JOIN_EVENT = 'cinema:join'

// 3.4: fica montado no App. Quando o mestre revela uma cinemática, todo player
// logado recebe o convite, em qualquer página. Quem chega no meio também vê.
export default function CinemaHost() {
  const { session, profile, isMestre, loading } = useAuth()
  const [invite, setInvite] = useState<CinemaInvite | null>(null)
  const [watching, setWatching] = useState<CinemaInvite | null>(null)
  const active = !loading && !!session && !!profile && !isMestre

  useEffect(() => {
    if (!active) return
    let alive = true
    // Sessão já em andamento ao abrir o site.
    void supabase.from('cinematics').select('id, title, youtube_id').eq('status', 'ao_vivo')
      .order('revealed_at', { ascending: false }).limit(1)
      .then(({ data }) => { if (alive && data?.[0]) setInvite(data[0] as CinemaInvite) })
    const stop = listenCinema({
      invite: (p) => setInvite(p),
      end: (p) => setInvite((cur) => (cur?.id === p.id ? null : cur)),
    })
    const onJoin = (e: Event) => {
      const c = (e as CustomEvent<CinemaInvite>).detail
      setInvite(null)
      setWatching(c)
    }
    window.addEventListener(CINEMA_JOIN_EVENT, onJoin)
    return () => { alive = false; stop(); window.removeEventListener(CINEMA_JOIN_EVENT, onJoin) }
  }, [active])

  if (!active) return null

  if (watching && session && profile) {
    return <LiveViewer cinematic={watching} userId={session.user.id} userName={profile.username} onClose={() => setWatching(null)} />
  }

  if (!invite) return null
  return (
    <div className="fixed inset-x-0 bottom-4 z-[110] flex justify-center px-4" role="alertdialog" aria-labelledby="cinema-invite-title">
      <div className="relative flex w-full max-w-md items-center gap-4 border border-violet-400/60 bg-neutral-950/95 p-4">
        <HudCorners color="#c4b5fd" />
        <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-violet-400/60 bg-violet-500/10 text-violet-200">
          <Clapperboard size={24} strokeWidth={1.5} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[12px] uppercase tracking-[0.25em] text-violet-300">Nova cinemática</p>
          <p id="cinema-invite-title" className="truncate font-title font-bold text-white">{invite.title}</p>
          <p className="font-body text-xs text-neutral-400">O mestre está revelando agora.</p>
        </div>
        <button onClick={() => { setWatching(invite); setInvite(null) }}
          className="min-h-[44px] shrink-0 rounded-[3px] bg-white px-4 font-body text-sm font-semibold text-neutral-950">
          Assistir
        </button>
        <button onClick={() => setInvite(null)} aria-label="Agora não" className="-mr-1 flex h-11 w-8 shrink-0 items-center justify-center text-neutral-400 hover:text-white">
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
