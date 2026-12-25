import { supabase } from './supabase'

const BUCKET = 'battle-maps'
// Até 4K (3840x2160, 16:9). Imagem menor não é esticada: fica no tamanho do recorte.
const MAX_W = 3840
const RATIO = 16 / 9

// Recorta a imagem para 16:9 (corte central) e devolve um Blob JPEG pronto para upload.
export function fileTo16x9Jpeg(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const targetRatio = RATIO
      const srcRatio = img.width / img.height
      let sw = img.width
      let sh = img.height
      if (srcRatio > targetRatio) sw = Math.round(img.height * targetRatio)
      else sh = Math.round(img.width / targetRatio)
      const sx = Math.max(0, Math.round((img.width - sw) / 2))
      const sy = Math.max(0, Math.round((img.height - sh) / 2))
      const outW = Math.min(MAX_W, sw)
      const outH = Math.round(outW / RATIO)
      const canvas = document.createElement('canvas')
      canvas.width = outW
      canvas.height = outH
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('Canvas indisponivel.')); return }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH)
      // 85%: nítido em 4K com ~2–4 MB (baixa uma vez por combate).
      canvas.toBlob((blob) => { if (blob) resolve(blob); else reject(new Error('Falha ao processar a imagem.')) }, 'image/jpeg', 0.85)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Arquivo de imagem invalido.')) }
    img.src = url
  })
}

// Envia o mapa (ja recortado em 16:9) e devolve a URL publica.
export async function uploadBattleMap(file: File): Promise<string> {
  const blob = await fileTo16x9Jpeg(file)
  const path = crypto.randomUUID() + '.jpg'
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error('Falha ao enviar o mapa: ' + error.message)
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}