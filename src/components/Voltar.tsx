import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, LogOut } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'

// 5.7: um botão de voltar e um de sair para o site inteiro. Regra de lugar:
// - página comum: Voltar no canto de cima à esquerda, antes do título;
// - tela cheia (Destinos, mapas): o mesmo Voltar com fundo (`sobre`), também à esquerda;
// - Sair (da conta) no canto de cima à direita dos menus.
// Dentro de partida (mesa de combate, Natal) a saída fica no painel do jogo.

const BASE = 'inline-flex min-h-11 items-center gap-1.5 font-body text-sm transition-colors'

/** Sem `to`, volta ao menu de quem está logado. Com `onClick`, vira botão. */
export default function Voltar({ to, onClick, children = 'Voltar', sobre, className = '' }: {
  to?: string
  onClick?: () => void
  children?: ReactNode
  /** Sobre mapa ou tela cheia: ganha fundo e borda para ler em cima de qualquer coisa. */
  sobre?: boolean
  className?: string
}) {
  const { isMestre } = useAuth()
  const estilo = `${BASE} ${sobre ? 'border border-neutral-800 bg-[#05070d]/80 px-4 text-neutral-200 hover:text-white' : 'text-neutral-400 hover:text-white'} ${className}`
  const dentro = <><ArrowLeft size={16} aria-hidden /> {children}</>
  if (onClick) return <button type="button" onClick={onClick} className={estilo}>{dentro}</button>
  return <Link to={to ?? (isMestre ? '/player/mestre' : '/player/painel')} className={estilo}>{dentro}</Link>
}

export function Sair({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${BASE} text-neutral-500 hover:text-white`}>
      <LogOut size={16} strokeWidth={1.75} aria-hidden /> Sair
    </button>
  )
}
