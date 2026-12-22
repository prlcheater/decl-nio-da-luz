import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/lib/AuthContext'
import { useMenus, type ChaveMenu } from '@/lib/menus'

/** Página que o mestre pode esconder: jogador volta ao menu dele, até pelo link direto. */
export default function MenuLiberado({ chave, children }: { chave: ChaveMenu; children: ReactNode }) {
  const { isMestre, loading } = useAuth()
  const menus = useMenus()
  if (loading || (!isMestre && !menus.carregado)) return null
  if (!isMestre && !menus.visivel(chave)) return <Navigate to="/player/painel" replace />
  return <>{children}</>
}
