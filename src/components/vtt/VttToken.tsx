import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import { Circle, Group, Image as KonvaImage } from 'react-konva'

const imageCache = new Map<string, HTMLImageElement>()

/** Carrega uma imagem uma vez por URL e a reaproveita entre tokens e renders. */
export function useLoadedImage(url: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(() => (url ? imageCache.get(url) ?? null : null))
  useEffect(() => {
    if (!url) { setImage(null); return }
    const cached = imageCache.get(url)
    if (cached) { setImage(cached); return }
    const img = new window.Image()
    img.decoding = 'async'
    img.src = url
    img.onload = () => { imageCache.set(url, img); setImage(img) }
    img.onerror = () => setImage(null)
    return () => { img.onload = null; img.onerror = null }
  }, [url])
  return image
}

type VttTokenProps = {
  participantId: string
  x: number
  y: number
  r: number
  imageUrl: string | null
  /** 3.1: anel único — azul (aliado) ou vermelho do tier (inimigo). */
  ringColor: string
  draggable: boolean
  onSelect: (participantId: string) => void
  /** Durante o arraste (para transmitir a posição ao vivo). */
  onDrag: (participantId: string, x: number, y: number) => void
  onMove: (participantId: string, x: number, y: number) => void
}

// Memoizado: com callbacks estáveis, só o token que mudou é redesenhado.
export const VttToken = memo(function VttToken({ participantId, x, y, r, imageUrl, ringColor, draggable, onSelect, onDrag, onMove }: VttTokenProps) {
  const image = useLoadedImage(imageUrl)
  const groupRef = useRef<Konva.Group>(null)
  const placed = useRef(false)

  // Posição controlada aqui: na primeira vez vai direto; depois desliza (movimento
  // de outro jogador chega em passos de ~33 ms e fica fluido). Quem arrasta não é tocado.
  useLayoutEffect(() => {
    const node = groupRef.current
    if (!node || node.isDragging()) return
    if (!placed.current) { node.position({ x, y }); placed.current = true; return }
    node.to({ x, y, duration: 0.09 })
  }, [x, y])

  const ok = !!image && image.width > 0 && image.height > 0
  const sq = ok ? Math.min(image.width, image.height) : 0
  const select = () => onSelect(participantId)
  return (
    <Group
      ref={groupRef}
      draggable={draggable}
      perfectDrawEnabled={false}
      onClick={select}
      onTap={select}
      onDragMove={(e) => onDrag(participantId, e.target.x(), e.target.y())}
      onDragEnd={(e) => onMove(participantId, e.target.x(), e.target.y())}
    >
      {ok ? (
        <Group clipFunc={(ctx) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.closePath() }}>
          <KonvaImage image={image} crop={{ x: (image.width - sq) / 2, y: (image.height - sq) / 2, width: sq, height: sq }} x={-r} y={-r} width={r * 2} height={r * 2} />
        </Group>
      ) : (
        <Circle radius={r} fill={ringColor} opacity={0.85} />
      )}
      {/* Um anel só. A vez e o alvo são miras em HTML por cima (Vtt.tsx). */}
      <Circle radius={r + 1} stroke={ringColor} strokeWidth={2.5} listening={false} perfectDrawEnabled={false} />
    </Group>
  )
})
