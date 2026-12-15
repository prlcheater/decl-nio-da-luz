import { useEffect, useRef, useState } from 'react'
import { loadYouTubeApi, type YTPlayer } from '@/lib/cinema'

type Props = {
  videoId: string
  /** Controles do YouTube: só para reassistir. Ao vivo quem controla é o mestre. */
  controls?: boolean
  autoplay?: boolean
  onReady?: (p: YTPlayer) => void
  onStateChange?: (state: number) => void
  className?: string
}

/** Player oficial do YouTube (IFrame API), ocupando o contêiner em 16:9. */
export default function YouTubePlayer({ videoId, controls = true, autoplay = false, onReady, onStateChange, className = '' }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const cb = useRef({ onReady, onStateChange })
  cb.current = { onReady, onStateChange }
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let player: YTPlayer | null = null
    let cancelled = false
    const mount = document.createElement('div')
    hostRef.current?.appendChild(mount)
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        player = new YT.Player(mount, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            controls: controls ? 1 : 0,
            disablekb: controls ? 0 : 1,
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            iv_load_policy: 3,
            fs: controls ? 1 : 0,
          },
          events: {
            onReady: () => { if (!cancelled && player) cb.current.onReady?.(player) },
            onStateChange: (e: { data: number }) => cb.current.onStateChange?.(e.data),
            onError: () => setError('O YouTube não deixou tocar este vídeo. Confira se ele está como "Não listado" e com a incorporação permitida.'),
          },
        })
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      cancelled = true
      try { player?.destroy() } catch { /* já removido */ }
      mount.remove()
    }
  }, [videoId, controls, autoplay])

  return (
    <div className={'relative aspect-video w-full overflow-hidden bg-black ' + className}>
      <div ref={hostRef} className="absolute inset-0 [&>*]:h-full [&>*]:w-full" />
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center font-body text-sm text-neutral-300">
          {error}
        </div>
      )}
    </div>
  )
}
