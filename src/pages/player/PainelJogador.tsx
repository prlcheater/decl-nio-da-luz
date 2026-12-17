import { Navigate } from 'react-router-dom'
import { BookOpenText, Clapperboard, UserRound } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import { LaunchPanel, MenuHeader, MenuSection, MenuTile, type MenuItem } from '@/components/GameMenu'

const ITEMS: MenuItem[] = [
  { to: '/player/ficha', label: 'Minha ficha', desc: 'Atributos, habilidades, itens e lore.', icon: UserRound, code: '01', color: '#d4d4d8' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas da mesa.', icon: BookOpenText, code: '02', color: '#fbbf24' },
  { to: '/player/cinematicas', label: 'Cinemáticas', desc: 'Os vídeos revelados pelo mestre.', icon: Clapperboard, code: '03', color: '#c4b5fd' },
]

// 4.0: menu do jogador no mesmo console do mestre.
export default function PainelJogador() {
  const { isMestre, profile, signOut, loading } = useAuth()
  if (loading) return null
  if (isMestre) return <Navigate to="/player/mestre" replace />

  return (
    <div className="character-sheet mx-auto max-w-[96rem] px-4 py-14 sm:px-10 sm:py-20">
      <MenuHeader kicker="Terminal do elementalista" title="Área do Player" subtitle={`Bem-vindo${profile ? `, ${profile.username}` : ''}.`} onExit={signOut} />
      <Reveal trigger="mount" delay={60} className="mt-10 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2"><LaunchPanel kicker="Sistema de combate" title="Mesa de combate" desc="Entre quando o mestre abrir o combate." /></div>
        <MenuTile item={ITEMS[0]} tall />
      </Reveal>
      <Reveal trigger="mount" delay={120}>
        <MenuSection label="Arquivo">
          <div className="grid gap-4 sm:grid-cols-2">
            {ITEMS.slice(1).map((item) => <MenuTile key={item.to} item={item} />)}
          </div>
        </MenuSection>
      </Reveal>
    </div>
  )
}
