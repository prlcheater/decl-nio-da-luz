import { NavLink } from 'react-router-dom'
import { Home, BookOpen, User } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import GlassSurface from '@/components/GlassSurface'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[44px] items-center gap-1.5 rounded-[3px] px-3 font-body text-sm font-medium transition-colors duration-150 ${
    isActive ? 'bg-white/15 text-white' : 'text-neutral-300 hover:bg-white/10 hover:text-white'
  }`

// Em telas de toque a refração do vidro custa caro: fica só o desfoque.
const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches

const GLASS_PILL = {
  width: 'auto',
  height: 'auto',
  borderRadius: 4,
  borderWidth: 0.06,
  brightness: 55,
  opacity: 0.9,
  blur: 12,
  displace: 0.25,
  backgroundOpacity: 0.06,
  saturation: 1.12,
  refraction: !IS_TOUCH,
} as const

// Menu do topo: duas peças compactas de vidro — a barra com os 3 itens e um chip
// menor só com o primeiro nome da ficha (que leva à área do player).
export default function Navbar() {
  const { session, profile, loading } = useAuth()
  const welcomeName = !loading && session && profile ? profile.username : null
  const firstName = welcomeName ? welcomeName.trim().split(/\s+/)[0] : null

  return (
    <nav
      aria-label="Principal"
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-4"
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

      <GlassSurface {...GLASS_PILL}>
        <div className="flex items-center gap-0.5 px-1 py-0.5">
          <NavLink to="/" end className={linkClass}>
            <Home size={15} strokeWidth={1.75} />
            <span>Home</span>
          </NavLink>
          <NavLink to="/codice" className={linkClass}>
            <BookOpen size={15} strokeWidth={1.75} />
            <span>Códice</span>
          </NavLink>
        </div>
      </GlassSurface>

      <GlassSurface {...GLASS_PILL}>
        <NavLink
          to={session ? '/player' : '/login'}
          className="flex min-h-[44px] min-w-0 max-w-full items-center gap-1.5 px-3 font-body text-sm font-medium text-neutral-200 transition-colors duration-300 hover:text-white"
        >
          {session && <User size={16} strokeWidth={1.75} className="shrink-0" style={{ stroke: 'url(#player-icon-gradient)' }} />}
          <span className="text-silver truncate font-semibold">{firstName ?? 'Área do Player'}</span>
        </NavLink>
      </GlassSurface>
    </nav>
  )
}
