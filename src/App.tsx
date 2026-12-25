import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react'
import { useLocation, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/lib/AuthContext'
import Navbar from '@/components/Navbar'
import VersionBadge from '@/components/VersionBadge'
import ProtectedRoute from '@/components/ProtectedRoute'
import ErrorBoundary from '@/components/ErrorBoundary'
import { DiceFeedHost } from '@/components/DiceOverlay'
import { IconGradientDefs } from '@/lib/iconGradients'
import { RouteMeta } from '@/lib/seo'
import MenuLiberado from '@/components/MenuLiberado'
import ChegadaDestinos from '@/components/destinos/Chegada'
import type { ChaveMenu } from '@/lib/menus'
// Home fica no bundle inicial (primeira dobra); o resto entra por rota.
import Home from '@/pages/Home'

// Fundo WebGL decorativo: entra num arquivo à parte, sem atrasar a primeira pintura.
const SiteBackground = lazy(() => import('@/components/SiteBackground'))

// Importadores nomeados: a mesma função serve ao lazy() e ao pré-carregamento.
const loadCodex = () => import('@/pages/Codex')
const loadLivro = () => import('@/pages/Livro')
const loadLogin = () => import('@/pages/Login')
const loadPlayerHome = () => import('@/pages/player/PlayerHome')
const loadMinhaFicha = () => import('@/pages/player/MinhaFicha')
const loadVtt = () => import('@/pages/player/Vtt')
// Destinos: guardada ao chegar, para abrir direto (sem nem um quadro de espera).
let destinosPronto: ComponentType | null = null
const loadDestinos = () => import('@/pages/player/Destinos').then((m) => { destinosPronto = m.default; return m })

const Codex = lazy(loadCodex)
const Livro = lazy(loadLivro)
const Login = lazy(loadLogin)
const PlayerHome = lazy(loadPlayerHome)
const MinhaFicha = lazy(loadMinhaFicha)
const loadCriarFicha = () => import('@/pages/player/CriarFicha')
const CriarFicha = lazy(loadCriarFicha)
const loadPainelMestre = () => import('@/pages/player/PainelMestre')
const PainelMestre = lazy(loadPainelMestre)
const loadPainelJogador = () => import('@/pages/player/PainelJogador')
const PainelJogador = lazy(loadPainelJogador)
const loadLoresDoVerso = () => import('@/pages/player/LoresDoVerso')
const LoresDoVerso = lazy(loadLoresDoVerso)
const loadFichas = () => import('@/pages/player/Fichas')
const Fichas = lazy(loadFichas)
const loadFichaInimigo = () => import('@/pages/player/FichaInimigo')
const FichaInimigo = lazy(loadFichaInimigo)
const Vtt = lazy(loadVtt)
const loadMetricas = () => import('@/pages/player/Metricas')
const Metricas = lazy(loadMetricas)
const loadCinematicas = () => import('@/pages/player/Cinematicas')
const Cinematicas = lazy(loadCinematicas)
const loadObjetivos = () => import('@/pages/player/Objetivos')
const Objetivos = lazy(loadObjetivos)
const DestinosV3 = lazy(() => import('@/pages/player/DestinosV3'))
const loadMiniJogos = () => import('@/pages/player/MiniJogos')
const MiniJogos = lazy(loadMiniJogos)
const DestinosLazy = lazy(loadDestinos)
/** Já baixada: abre na hora. Ainda a caminho: a entrada "Carregando destinos". */
function Destinos() {
  const Pronta = destinosPronto
  return Pronta ? <Pronta /> : <Suspense fallback={<ChegadaDestinos />}><DestinosLazy /></Suspense>
}
const loadNatal = () => import('@/pages/player/Natal')
const Natal = lazy(loadNatal)
const CinemaHost = lazy(() => import('@/components/cinema/CinemaHost'))
const CombatEndHost = lazy(() => import('@/components/vtt/CombatEndHost'))

const guard = (node: ReactNode) => <ProtectedRoute>{node}</ProtectedRoute>
/** Página que o mestre pode esconder dos jogadores (5.8). */
const menu = (chave: ChaveMenu, node: ReactNode) => guard(<MenuLiberado chave={chave}>{node}</MenuLiberado>)

/** 6.0: telas de dentro, na ordem em que costumam ser abertas. O mapa da Terra e o de setor entram também. */
const TELAS_DE_DENTRO = [
  loadPlayerHome, loadPainelJogador, loadPainelMestre, loadMinhaFicha, loadDestinos,
  () => import('@/pages/player/MapaPlanetas'), loadVtt, loadFichas, loadLoresDoVerso, loadMetricas,
  loadCinematicas, loadObjetivos, loadMiniJogos, loadFichaInimigo, loadCriarFicha,
  () => import('@/pages/player/SetorMapa'), loadNatal, loadCodex, loadLivro,
]

/**
 * Navegação sem "Carregando…": com o navegador ocioso, baixa as telas em segundo plano
 * (visitante: Login; logado: 6.0, todos os menus de dentro, um por vez, sem disputar com a tela aberta).
 * Respeita a economia de dados do celular.
 */
function RoutePrefetch() {
  const { session, loading } = useAuth()
  const loggedIn = !!session
  useEffect(() => {
    if (loading) return
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData) return
    // Visitante: só o Login (Codex e Livro puxam o motion, que a Home evita de propósito).
    // 5.9: Destinos entra junto, para abrir sem "Carregando".
    const loaders = loggedIn ? TELAS_DE_DENTRO : [loadLogin]
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    let vivo = true, i = 0, id = 0
    // Uma tela por folga do navegador: baixa e prepara a seguinte só depois que esta terminar.
    const agendar = (cb: () => void) => { id = w.requestIdleCallback ? w.requestIdleCallback(cb, { timeout: 3000 }) : window.setTimeout(cb, 300) }
    const proxima = () => {
      if (!vivo || i >= loaders.length) return
      const load = loaders[i++]
      void load().catch(() => {}).finally(() => { if (vivo) agendar(proxima) })
    }
    agendar(proxima)
    return () => { vivo = false; if (w.cancelIdleCallback) w.cancelIdleCallback(id); else clearTimeout(id) }
  }, [loggedIn, loading])
  return null
}

export default function App() {
  const { pathname } = useLocation()
  // Telas cheias: sem menu nem fundo do site.
  const inVtt = ['/player/vtt', '/player/natal', '/player/mestre/mapa', '/player/navegador', '/player/destinos-v3'].some((r) => pathname.startsWith(r))
  return (
    <AuthProvider>
      <RoutePrefetch />
      <RouteMeta />
      <IconGradientDefs />
      {/* Fundo animado só na Home; no resto um fundo estático neutro (desempenho). */}
      {!inVtt && <Suspense fallback={<div className="site-bg" aria-hidden />}><SiteBackground /></Suspense>}
      <DiceFeedHost />
      <Suspense fallback={null}><CinemaHost /></Suspense>
      <Suspense fallback={null}><CombatEndHost /></Suspense>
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
            <Route path="/codice" element={<Codex />} />
            <Route path="/codex" element={<Navigate to="/codice" replace />} />
            <Route path="/livro" element={<Livro />} />
            <Route path="/login" element={<Login />} />
            <Route path="/player" element={guard(<PlayerHome />)} />
            <Route path="/player/painel" element={guard(<PainelJogador />)} />
            <Route path="/player/lores" element={menu('lores', <LoresDoVerso />)} />
            <Route path="/player/cinematicas" element={menu('cinematicas', <Cinematicas />)} />
            <Route path="/player/ficha" element={menu('ficha', <MinhaFicha />)} />
            <Route path="/player/ficha/criar" element={guard(<CriarFicha />)} />
            <Route path="/player/ficha/:id" element={guard(<MinhaFicha />)} />
            <Route path="/player/minha-ficha/criar" element={guard(<CriarFicha key="self" mode="self" />)} />
            <Route path="/player/mestre" element={guard(<PainelMestre />)} />
            <Route path="/player/mestre/fichas" element={guard(<Fichas />)} />
            <Route path="/player/mestre/elementalistas" element={<Navigate to="/player/mestre/fichas#elementalistas" replace />} />
            <Route path="/player/mestre/npcs" element={<Navigate to="/player/mestre/fichas#npcs" replace />} />
            <Route path="/player/mestre/npcs/criar" element={guard(<CriarFicha key="npc" mode="npc" />)} />
            <Route path="/player/mestre/inimigos" element={<Navigate to="/player/mestre/fichas#inimigos" replace />} />
            <Route path="/player/mestre/inimigos/:id" element={guard(<FichaInimigo />)} />
            <Route path="/player/mestre/dados" element={<Navigate to="/player/mestre" replace />} />
            <Route path="/player/mestre/mapa" element={menu('destinos', <Destinos />)} />
            <Route path="/player/mestre/destinos-2" element={<Navigate to="/player/mestre/mapa" replace />} />
            <Route path="/player/navegador" element={menu('destinos', <Destinos />)} />
            <Route path="/player/destinos-v3" element={menu('destinos3', <DestinosV3 />)} />
            <Route path="/player/objetivos" element={menu('objetivos', <Objetivos />)} />
            <Route path="/player/mini-jogos" element={menu('mini-jogos', <MiniJogos />)} />
            <Route path="/player/metricas" element={menu('metricas', <Metricas />)} />
            <Route path="/player/natal" element={menu('natal', <Natal />)} />
            <Route path="/player/vtt" element={guard(<Vtt />)} />
            <Route path="/player/combate" element={<Navigate to="/player/vtt" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AuthProvider>
  )
}
