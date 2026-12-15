import { Navigate } from 'react-router-dom'
import { useAuth } from '@/lib/AuthContext'

export default function PlayerHome() {
  const { isMestre, loading } = useAuth()

  if (loading) return null
  // Mestre: console com todas as fichas. Player (3.3): menu com ficha, mesa e Lores do Verso.
  return <Navigate to={isMestre ? '/player/mestre' : '/player/painel'} replace />
}
