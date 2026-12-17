import { useRef, useState, type ChangeEvent } from 'react'
import { Trash2 } from 'lucide-react'
import Reveal from '@/components/Reveal'

// Recomendado: PNG 1024x1536 com fundo transparente, personagem virado para a esquerda.
/** 3.5: Skill Cut-in (estilo Grand Chase). Galeria de artes do personagem; a escolhida sobe no VTT em todas as Supremas. */
export default function CutinEditor({ images, selected, onSave, who = 'o personagem' }: { who?: string; images: string[]; selected: string | null; onSave: (patch: { cutin_images?: string[]; ult_image_url?: string | null }) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      // Reduz para no máximo 900 px de altura (WebP mantém a transparência).
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = reject
        i.src = URL.createObjectURL(file)
      })
      const k = Math.min(1, 900 / img.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * k)
      canvas.height = Math.round(img.height * k)
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(img.src)
      const url = canvas.toDataURL('image/webp', 0.85)
      // A primeira arte já fica escolhida.
      onSave({ cutin_images: [...images, url], ...(selected ? {} : { ult_image_url: url }) })
    } finally { setBusy(false) }
  }
  function remove(url: string) {
    onSave({ cutin_images: images.filter((u) => u !== url), ...(selected === url ? { ult_image_url: null } : {}) })
  }
  return (
    <Reveal trigger="mount" delay={90} className="mt-3">
      <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-body text-sm text-neutral-200">Skill Cut-in</p>
            <p className="font-body text-[12px] text-neutral-400">Arte que sobe na mesa quando {who} usa uma Suprema. Toque numa arte para escolher. Use PNG sem fundo.</p>
          </div>
          <button onClick={() => inputRef.current?.click()} disabled={busy} className="shrink-0 rounded-full bg-white px-3 py-1.5 font-body text-xs font-semibold text-neutral-950 disabled:opacity-50">{busy ? 'Enviando…' : 'Adicionar'}</button>
        </div>
        {images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {images.map((url, i) => {
              const on = url === selected
              return (
                <div key={i} className="relative">
                  <button onClick={() => onSave({ ult_image_url: on ? null : url })} aria-pressed={on} aria-label={on ? 'Arte escolhida' : 'Escolher esta arte'}
                    className={'flex h-24 w-20 items-end justify-center overflow-hidden rounded-lg border-2 bg-neutral-900 transition-colors ' + (on ? 'border-amber-300' : 'border-neutral-700 hover:border-neutral-500')}>
                    <img src={url} alt="" className="h-full w-full object-contain" />
                  </button>
                  {on && <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-amber-300 px-1.5 font-body text-[11px] font-bold text-neutral-950">Em uso</span>}
                  <button onClick={() => remove(url)} aria-label="Remover arte" title="Remover arte" className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center text-neutral-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] transition-colors hover:text-red-400"><Trash2 size={14} /></button>
                </div>
              )
            })}
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
      </div>
    </Reveal>
  )
}
