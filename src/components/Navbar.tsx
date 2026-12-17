import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Home, BookOpen, BookText, User } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-9 items-center gap-1.5 rounded-[3px] px-2.5 py-1.5 font-body text-xs sm:text-sm tracking-wide transition-colors duration-300 ${
    isActive ? 'bg-white/15 text-white' : 'text-neutral-300 hover:bg-white/10 hover:text-white'
  }`

// Entra em fade depois que o título da página já está bem avançado na sua animação (~1.1s).
const MENU_REVEAL_MS = 1100
// Menu do topo: duas peças compactas de vidro — a barra com os 3 itens e um chip
// menor só com o primeiro nome da ficha (que leva à área do player).
export default function Navbar() {
  const { session, profile, loading } = useAuth()
  const { pathname } = useLocation()
  const [visible, setVisible] = useState(false)
  const welcomeName = !loading && session && profile ? profile.username : null
  const firstName = welcomeName ? welcomeName.trim().split(/\s+/)[0] : null

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), MENU_REVEAL_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <nav
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-4"
      style={{ opacity: visible || pathname.startsWith('/player') ? 1 : 0, transition: 'opacity 0.4s cubic-bezier(0.16,1,0.3,1)' }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id="player-icon-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f5f5f5" />
            <stop offset="50%" stopColor="#c9ccd3" />
            <stop offset="100%" stopColor="#9ca3af" />
          </linearGradient>
        </defs>
      </svg>

      <div className="rounded-[4px] border border-white/10 bg-neutral-900/80 shadow-lg shadow-black/30">
        <div className="flex items-center gap-0.5 px-1 py-0.5">
          <NavLink to="/" end className={linkClass} aria-label="Home">
            <Home size={15} strokeWidth={1.75} />
            <span className="hidden sm:inline">Home</span>
          </NavLink>
          <NavLink to="/codice" className={linkClass} aria-label="Códice">
            <BookOpen size={15} strokeWidth={1.75} />
            <span className="hidden sm:inline">Códice</span>
          </NavLink>
          <NavLink to="/livro" className={linkClass} aria-label="Livro">
            <BookText size={15} strokeWidth={1.75} />
            <span className="hidden sm:inline">Livro</span>
          </NavLink>
        </div>
      </div>

      <div className="rounded-[4px] border border-white/10 bg-neutral-900/80 shadow-lg shadow-black/30">
        <NavLink
          to={session ? '/player' : '/login'}
          className="flex min-h-9 min-w-0 max-w-full items-center gap-1.5 px-3 py-1 font-body text-xs sm:text-sm text-neutral-200 transition-colors duration-300 hover:text-white"
        >
          {session && <User size={16} strokeWidth={1.75} className="shrink-0" style={{ stroke: 'url(#player-icon-gradient)' }} />}
          <span className="text-silver truncate font-semibold">{firstName ?? 'Área do Player'}</span>
        </NavLink>
      </div>
    </nav>
  )
}
