import { lazy, Suspense, type ReactNode } from 'react'
import { useLocation, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/lib/AuthContext'
import Navbar from '@/components/Navbar'
import VersionBadge from '@/components/VersionBadge'
import SmoothScroll from '@/components/SmoothScroll'
import ProtectedRoute from '@/components/ProtectedRoute'
import ErrorBoundary from '@/components/ErrorBoundary'
import { DiceFeedHost } from '@/components/DiceOverlay'
// Home fica no bundle inicial (primeira dobra); o resto entra por rota.
import Home from '@/pages/Home'

// Fundo WebGL decorativo: entra num arquivo à parte, sem atrasar a primeira pintura.
const SiteBackground = lazy(() => import('@/components/SiteBackground'))

const Codex = lazy(() => import('@/pages/Codex'))
const Livro = lazy(() => import('@/pages/Livro'))
const Login = lazy(() => import('@/pages/Login'))
const PlayerHome = lazy(() => import('@/pages/player/PlayerHome'))
const MinhaFicha = lazy(() => import('@/pages/player/MinhaFicha'))
const CriarFicha = lazy(() => import('@/pages/player/CriarFicha'))
const PainelMestre = lazy(() => import('@/pages/player/PainelMestre'))
const PainelElementalistas = lazy(() => import('@/pages/player/PainelElementalistas'))
const PainelInimigos = lazy(() => import('@/pages/player/PainelInimigos'))
const FichaInimigo = lazy(() => import('@/pages/player/FichaInimigo'))
const Vtt = lazy(() => import('@/pages/player/Vtt'))
const CentralDados = lazy(() => import('@/pages/player/CentralDados'))

const guard = (node: ReactNode) => <ProtectedRoute>{node}</ProtectedRoute>

export default function App() {
  const { pathname } = useLocation()
  const inVtt = pathname.startsWith('/player/vtt')
  return (
    <AuthProvider>
      {!inVtt && <SmoothScroll />}
      {!inVtt && <Suspense fallback={null}><SiteBackground /></Suspense>}
      <DiceFeedHost />
      {!inVtt && <Navbar />}
      {pathname.startsWith('/player') && !inVtt && (
        <div className="fixed bottom-4 left-4 z-40">
          <VersionBadge compact />
        </div>
      )}
      <ErrorBoundary>
        <Suspense fallback={<div className="mx-auto max-w-4xl px-6 py-24 text-center font-body text-sm text-neutral-500">Carregando…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/codex" element={<Codex />} />
            <Route path="/livro" element={<Livro />} />
            <Route path="/login" element={<Login />} />
            <Route path="/player" element={guard(<PlayerHome />)} />
            <Route path="/player/ficha" element={guard(<MinhaFicha />)} />
            <Route path="/player/ficha/criar" element={guard(<CriarFicha />)} />
            <Route path="/player/ficha/:id" element={guard(<MinhaFicha />)} />
            <Route path="/player/minha-ficha/criar" element={guard(<CriarFicha key="self" mode="self" />)} />
            <Route path="/player/mestre" element={guard(<PainelMestre />)} />
            <Route path="/player/mestre/elementalistas" element={guard(<PainelElementalistas />)} />
            <Route path="/player/mestre/npcs" element={guard(<PainelElementalistas key="npcs" npc />)} />
            <Route path="/player/mestre/npcs/criar" element={guard(<CriarFicha key="npc" mode="npc" />)} />
            <Route path="/player/mestre/inimigos" element={guard(<PainelInimigos />)} />
            <Route path="/player/mestre/inimigos/:id" element={guard(<FichaInimigo />)} />
            <Route path="/player/mestre/dados" element={guard(<CentralDados />)} />
            <Route path="/player/vtt" element={guard(<Vtt />)} />
            <Route path="/player/combate" element={<Navigate to="/player/vtt" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AuthProvider>
  )
}
