import { Navigate } from 'react-router-dom'
import { BookOpenText, Clapperboard, Dices, Map as MapIcon, Skull, Sparkles, UserRound, Users } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import { LaunchPanel, MenuHeader, MenuSection, MenuTile, type MenuItem } from '@/components/GameMenu'

const FICHA: MenuItem = { to: '/player/ficha', label: 'Minha ficha', desc: 'Vinculada ao acesso de mestre.', icon: UserRound, code: '00', color: '#d4d4d8' }

// Gestão agrupada: quem está na mesa, quem enfrenta a mesa e o registro.
const ROSTER: MenuItem[] = [
  { to: '/player/mestre/elementalistas', label: 'Elementalistas', desc: 'Fichas dos jogadores.', icon: Sparkles, code: '01', color: '#a78bfa' },
  { to: '/player/mestre/npcs', label: 'Personagens do Mundo', desc: 'NPCs com ficha completa.', icon: Users, code: '02', color: '#7dd3fc' },
  { to: '/player/mestre/inimigos', label: 'Inimigos', desc: 'Cadastro e instâncias.', icon: Skull, code: '03', color: '#f87171' },
  { to: '/player/mestre/dados', label: 'Central de Dados', desc: 'Rolagens da mesa.', icon: Dices, code: '04', color: '#fbbf24' },
  { to: '/player/lores', label: 'Lores do Verso', desc: 'As histórias dos elementalistas.', icon: BookOpenText, code: '05', color: '#f59e0b' },
  { to: '/player/cinematicas', label: 'Cinemáticas', desc: 'Cadastrar e revelar ao vivo.', icon: Clapperboard, code: '06', color: '#c4b5fd' },
  { to: '/player/mestre/mapa', label: 'Navegador', desc: 'Planetas e setores da jornada.', icon: MapIcon, code: '07', color: '#67e8f9' },
]

export default function PainelMestre() {
  const { isMestre, profile, signOut } = useAuth()
  if (!isMestre) return <Navigate to="/player" replace />

  return (
    <div className="character-sheet mx-auto max-w-[96rem] px-4 py-14 sm:px-10 sm:py-20">
      <MenuHeader kicker="Console do mestre" title="Área do Mestre" subtitle={`Acesso de mestre${profile ? `, ${profile.username}` : ''}.`} onExit={signOut} />
      <Reveal trigger="mount" delay={60} className="mt-10 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2"><LaunchPanel kicker="Sistema de combate · online" title="Iniciar mesa de combate" desc="Mapa, tokens, iniciativa e ações por turno." /></div>
        <MenuTile item={FICHA} tall />
      </Reveal>
      <Reveal trigger="mount" delay={120}>
        <MenuSection label="Gestão">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROSTER.map((item) => <MenuTile key={item.to} item={item} />)}
          </div>
        </MenuSection>
      </Reveal>
    </div>
  )
}
