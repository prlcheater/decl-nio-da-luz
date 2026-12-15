import { useCallback, useEffect, useRef, useState } from 'react'
import { Film, Pause, Play, RotateCcw, RotateCw, Users, X } from 'lucide-react'
import HudCorners from '@/components/HudCorners'
import YouTubePlayer from './YouTubePlayer'
import { listenCinema, sendCinema, type CinemaInvite, type CinemaState, type YTPlayer } from '@/lib/cinema'

const PLAYING = 1
const BUFFERING = 3
const ENDED = 0
// Diferença tolerada antes de o player pular para o tempo do mestre (segundos).
const DRIFT = 1.5
// Último estado do mestre por cinemática: ao minimizar e voltar, retoma dali.
const directorMemo = new Map<string, { t: number; playing: boolean }>()

function Frame({ title, badge, children, onClose, closeLabel }: {
  title: string; badge: string; children: React.ReactNode; onClose: () => void; closeLabel: string
}) {
  return (
    <div className="fixed inset-0 z-[120] flex flex-col bg-neutral-950/95 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 pb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.25em] text-violet-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" aria-hidden />
            {badge}
          </p>
          <p className="truncate font-title text-lg font-bold text-white sm:text-xl">{title}</p>
        </div>
        <button onClick={onClose} className="flex min-h-[44px] shrink-0 items-center gap-1.5 px-2 font-body text-sm text-neutral-300 transition-colors hover:text-white">
          <X size={18} /> {closeLabel}
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center">{children}</div>
    </div>
  )
}

/** Mestre: controla o vídeo para todos e encerra a sessão (aí ela fica salva). */
export function LiveDirector({ cinematic, onFinish, onClose }: {
  cinematic: CinemaInvite
  onFinish: () => Promise<void>
  onClose: () => void
}) {
  const player = useRef<YTPlayer | null>(null)
  const [playing, setPlaying] = useState(false)
  const [viewers, setViewers] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const broadcast = useCallback((isPlaying: boolean) => {
    const t = player.current?.getCurrentTime() ?? 0
    const state: CinemaState = { id: cinematic.id, playing: isPlaying, t }
    directorMemo.set(cinematic.id, { t, playing: isPlaying })
    void sendCinema('state', state)
  }, [cinematic.id])

  // Quem chega (ou chega atrasado) pede o estado; o mestre responde na hora.
  useEffect(() => listenCinema({
    hello: (p) => {
      if (p.id !== cinematic.id) return
      if (p.user) setViewers((v) => ({ ...v, [p.user]: p.name || 'Player' }))
      broadcast(player.current?.getPlayerState() === PLAYING)
    },
  }), [cinematic.id, broadcast])

  // Enquanto toca, reenvia o tempo a cada 2 s (corrige quem atrasou).
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => broadcast(true), 2000)
    return () => clearInterval(id)
  }, [playing, broadcast])

  const play = () => { player.current?.playVideo(); setPlaying(true); setTimeout(() => broadcast(true), 150) }
  const pause = () => { player.current?.pauseVideo(); setPlaying(false); broadcast(false) }
  const jump = (d: number) => {
    const p = player.current
    if (!p) return
    p.seekTo(Math.max(0, p.getCurrentTime() + d), true)
    setTimeout(() => broadcast(playing), 150)
  }
  const finish = async () => {
    setBusy(true)
    player.current?.pauseVideo()
    try { await onFinish() } finally { setBusy(false) }
  }

  const count = Object.keys(viewers).length

  return (
    <Frame title={cinematic.title} badge="Ao vivo · você controla" onClose={onClose} closeLabel="Minimizar">
      <div className="relative border border-violet-400/40">
        <HudCorners color="#c4b5fd" />
        <YouTubePlayer videoId={cinematic.youtube_id} controls={false}
          onReady={(p) => {
            player.current = p
            const memo = directorMemo.get(cinematic.id)
            if (memo) {
              p.seekTo(memo.t, true)
              if (memo.playing) { p.playVideo(); setPlaying(true) }
              setTimeout(() => broadcast(memo.playing), 300)
            } else broadcast(false)
          }}
          onStateChange={(s) => {
            if (s === ENDED) { setPlaying(false); broadcast(false) }
          }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={() => jump(-10)} aria-label="Voltar 10 segundos" className="flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-neutral-700 px-3 font-body text-sm text-neutral-200 hover:border-violet-300">
          <RotateCcw size={16} /> 10s
        </button>
        {playing ? (
          <button onClick={pause} className="flex min-h-[44px] items-center gap-2 rounded-[3px] bg-white px-5 font-body text-sm font-semibold text-neutral-950">
            <Pause size={16} /> Pausar para todos
          </button>
        ) : (
          <button onClick={play} className="flex min-h-[44px] items-center gap-2 rounded-[3px] bg-white px-5 font-body text-sm font-semibold text-neutral-950">
            <Play size={16} /> Dar play para todos
          </button>
        )}
        <button onClick={() => jump(10)} aria-label="Avançar 10 segundos" className="flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-neutral-700 px-3 font-body text-sm text-neutral-200 hover:border-violet-300">
          10s <RotateCw size={16} />
        </button>
        <span className="ml-1 flex items-center gap-1.5 font-body text-sm text-neutral-400" title={Object.values(viewers).join(', ')}>
          <Users size={16} /> {count === 0 ? 'Aguardando players' : `${count} assistindo`}
        </span>
        <button onClick={finish} disabled={busy} className="ml-auto flex min-h-[44px] items-center gap-2 rounded-[3px] border border-violet-400/70 bg-violet-500/15 px-4 font-body text-sm font-semibold text-violet-100 hover:bg-violet-500/30 disabled:opacity-50">
          <Film size={16} /> {busy ? 'Salvando…' : 'Encerrar e salvar'}
        </button>
      </div>
      {count > 0 && (
        <p className="mt-2 font-body text-sm text-neutral-400">Na sala: {Object.values(viewers).join(', ')}</p>
      )}
    </Frame>
  )
}

/** Player: segue o mestre (sem controles próprios). */
export function LiveViewer({ cinematic, userId, userName, onClose }: {
  cinematic: CinemaInvite
  userId: string
  userName: string
  onClose: () => void
}) {
  const player = useRef<YTPlayer | null>(null)
  const last = useRef<CinemaState | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [ended, setEnded] = useState(false)
  const [waiting, setWaiting] = useState(true)

  const apply = useCallback((s: CinemaState) => {
    const p = player.current
    if (!p) return
    const target = s.t + (s.playing ? 0.25 : 0)
    if (Math.abs(p.getCurrentTime() - target) > DRIFT) p.seekTo(target, true)
    const st = p.getPlayerState()
    if (s.playing) {
      setWaiting(false)
      if (st !== PLAYING && st !== BUFFERING) p.playVideo()
      // Navegador bloqueou o som automático: pede um toque.
      setTimeout(() => {
        const now = player.current?.getPlayerState()
        if (last.current?.playing && now !== PLAYING && now !== BUFFERING) setBlocked(true)
      }, 1500)
    } else if (st === PLAYING) {
      p.pauseVideo()
    }
  }, [])

  useEffect(() => listenCinema({
    state: (p) => {
      const s = p as CinemaState
      if (s.id !== cinematic.id) return
      last.current = s
      apply(s)
    },
    end: (p) => { if ((p as { id: string }).id === cinematic.id) { player.current?.pauseVideo(); setEnded(true) } },
  }), [cinematic.id, apply])

  const hello = useCallback(() => { void sendCinema('hello', { id: cinematic.id, user: userId, name: userName }) }, [cinematic.id, userId, userName])

  return (
    <Frame title={cinematic.title} badge="Ao vivo com o mestre" onClose={onClose} closeLabel="Sair">
      <div className="relative border border-violet-400/40">
        <HudCorners color="#c4b5fd" />
        <YouTubePlayer videoId={cinematic.youtube_id} controls={false}
          onReady={(p) => { player.current = p; hello(); if (last.current) apply(last.current) }}
          onStateChange={(s) => { if (s === PLAYING) setBlocked(false) }} />
        {/* Ao vivo, quem controla é o mestre: o vídeo não recebe cliques. */}
        <div className="absolute inset-0" aria-hidden />
        {(waiting || blocked || ended) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950/70 p-6 text-center">
            {ended ? (
              <>
                <p className="font-title text-xl font-bold text-white">Cinemática revelada</p>
                <p className="font-body text-sm text-neutral-300">Ela ficou salva em Cinemáticas para você reassistir quando quiser.</p>
                <button onClick={onClose} className="mt-1 min-h-[44px] rounded-[3px] bg-white px-5 font-body text-sm font-semibold text-neutral-950">Fechar</button>
              </>
            ) : blocked ? (
              <button onClick={() => { player.current?.unMute(); player.current?.playVideo(); setBlocked(false) }}
                className="flex min-h-[44px] items-center gap-2 rounded-[3px] bg-white px-5 font-body text-sm font-semibold text-neutral-950">
                <Play size={16} /> Toque para assistir
              </button>
            ) : (
              <p className="font-body text-sm text-neutral-200">Aguardando o mestre dar o play…</p>
            )}
          </div>
        )}
      </div>
    </Frame>
  )
}
