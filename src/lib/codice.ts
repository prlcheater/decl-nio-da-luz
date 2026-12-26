import { supabase } from './supabase'

// Códice dos jogadores (patch 53). Registros do universo que o mestre escreve e revela.
// Do que não foi revelado, o jogador só recebe que existe (conteúdo vem nulo do banco).

export type Categoria = 'personagens' | 'inimigos' | 'locais' | 'descobertas' | 'eventos'
export type Registro = {
  id: string
  categoria: Categoria
  grupo: string | null
  titulo: string | null
  subtitulo: string | null
  texto: string | null
  imagem: string | null
  ordem: number
  revelado: boolean
  revelado_em: string | null
}
export type Campos = Pick<Registro, 'categoria' | 'grupo' | 'titulo' | 'subtitulo' | 'texto' | 'ordem' | 'revelado'>

const BUCKET = 'codice'
const NOVO_MS = 2 * 24 * 60 * 60 * 1000

/** Revelado há menos de 2 dias: os jogadores veem o selo "Novo". */
export const ehNovo = (r: Pick<Registro, 'revelado_em'>) => !!r.revelado_em && Date.now() - new Date(r.revelado_em).getTime() < NOVO_MS

export async function listar(): Promise<{ registros: Registro[]; erro: string | null }> {
  const { data, error } = await supabase.rpc('codice_lista')
  if (error) return { registros: [], erro: 'Não foi possível carregar o Códice.' }
  return { registros: (data as Registro[] | null) ?? [], erro: null }
}

export async function salvar(id: string | null, campos: Campos): Promise<string> {
  const linha = { ...campos, grupo: campos.grupo?.trim() ?? '', titulo: campos.titulo?.trim() ?? '', subtitulo: campos.subtitulo?.trim() ?? '', texto: campos.texto ?? '' }
  const res = id
    ? await supabase.from('codice_registros').update(linha).eq('id', id).select('id').single()
    : await supabase.from('codice_registros').insert(linha).select('id').single()
  if (res.error) throw new Error('Não foi possível salvar.')
  return (res.data as { id: string }).id
}

export async function apagar(r: Registro) {
  const { error } = await supabase.from('codice_registros').delete().eq('id', r.id)
  if (error) throw new Error('Não foi possível apagar.')
  if (r.imagem) await supabase.storage.from(BUCKET).remove([r.imagem])
}

/** Reduz a imagem (lado maior até 1600 px) e converte para WebP antes de enviar. */
function reduzir(arquivo: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const k = Math.min(1, 1600 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * k)
      canvas.height = Math.round(img.height * k)
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('Não foi possível ler a imagem.')); return }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível ler a imagem.'))), 'image/webp', 0.82)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Arquivo de imagem inválido.')) }
    img.src = url
  })
}

export async function trocarImagem(id: string, anterior: string | null, arquivo: File): Promise<string> {
  const caminho = `${id}/${crypto.randomUUID()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, await reduzir(arquivo), { contentType: 'image/webp' })
  if (error) throw new Error('Não foi possível enviar a imagem.')
  const { error: e2 } = await supabase.from('codice_registros').update({ imagem: caminho }).eq('id', id)
  if (e2) throw new Error('Não foi possível salvar a imagem.')
  if (anterior) await supabase.storage.from(BUCKET).remove([anterior])
  return caminho
}

// Links assinados (6 h), pedidos em lote e guardados enquanto a página está aberta.
const links = new Map<string, string>()
export async function assinar(caminhos: string[]): Promise<Map<string, string>> {
  const faltam = [...new Set(caminhos)].filter((c) => !links.has(c))
  if (faltam.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(faltam, 60 * 60 * 6)
    for (const d of data ?? []) if (d.path && d.signedUrl) links.set(d.path, d.signedUrl)
  }
  return links
}
