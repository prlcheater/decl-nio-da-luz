import {
  Anchor, Biohazard, Building2, Castle, Crosshair, Factory, Flame, Landmark, MapPin, Mountain, Radar, Rocket,
  Satellite, Shield, Skull, Snowflake, Tent, TreePine, Waves, Zap, type LucideIcon,
} from 'lucide-react'
import { supabase } from './supabase'
import { fileTo16x9Jpeg } from './mapUpload'

// 6.1: Destinos v3 (teste). Lugares em árvore: destino > setor > subsetor (patch 51).
export type Nivel = 'destino' | 'setor' | 'subsetor'
export interface Local {
  id: string; pai: string | null; nivel: Nivel; nome: string; descricao: string
  icone: string; cor: string; x: number; y: number; imagem: string | null; revelado: boolean
}
export const FILHO: Record<Nivel, Nivel | null> = { destino: 'setor', setor: 'subsetor', subsetor: null }

export const ICONES: Record<string, LucideIcon> = {
  'map-pin': MapPin, mountain: Mountain, building: Building2, factory: Factory, skull: Skull, radar: Radar,
  satellite: Satellite, rocket: Rocket, shield: Shield, flame: Flame, snowflake: Snowflake, waves: Waves,
  tree: TreePine, castle: Castle, landmark: Landmark, crosshair: Crosshair, zap: Zap, biohazard: Biohazard,
  tent: Tent, anchor: Anchor,
}
export const CORES = ['#67e8f9', '#a78bfa', '#f59e0b', '#86efac', '#f87171', '#fbbf24', '#f4f7fc', '#60a5fa']

const BUCKET = 'destinos-v3'
const COLUNAS = 'id, pai, nivel, nome, descricao, icone, cor, x, y, imagem, revelado'

export async function listar(): Promise<{ locais: Local[]; erro: string | null }> {
  const { data, error } = await supabase.from('dv3_locais').select(COLUNAS).order('criado_em')
  if (error) return { locais: [], erro: error.code === '42P01' || /does not exist|schema cache/.test(error.message) ? 'Falta rodar o patch 51 no Supabase.' : error.message }
  return { locais: (data ?? []) as Local[], erro: null }
}

export async function criar(l: Partial<Local> & { nivel: Nivel }): Promise<Local> {
  const { data, error } = await supabase.from('dv3_locais').insert(l).select(COLUNAS).single()
  if (error) throw new Error(error.message)
  return data as Local
}

export async function salvar(id: string, campos: Partial<Local>) {
  const { error } = await supabase.from('dv3_locais').update(campos).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function apagar(l: Local, todos: Local[]) {
  // Leva junto as imagens dele e dos que estão abaixo (o banco apaga as linhas em cascata).
  const caminhos: string[] = []
  const juntar = (id: string) => { for (const f of todos.filter((x) => x.pai === id)) { if (f.imagem) caminhos.push(f.imagem); juntar(f.id) } }
  if (l.imagem) caminhos.push(l.imagem)
  juntar(l.id)
  const { error } = await supabase.from('dv3_locais').delete().eq('id', l.id)
  if (error) throw new Error(error.message)
  if (caminhos.length) await supabase.storage.from(BUCKET).remove(caminhos)
}

/** Recorta em 16:9, envia e troca a imagem do lugar (a antiga é apagada). */
export async function trocarImagem(l: Local, arquivo: File): Promise<string> {
  const blob = await fileTo16x9Jpeg(arquivo)
  const caminho = `${l.id}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error('Falha ao enviar a imagem: ' + error.message)
  await salvar(l.id, { imagem: caminho })
  if (l.imagem) await supabase.storage.from(BUCKET).remove([l.imagem])
  return caminho
}

const links = new Map<string, Promise<string | null>>()
/** Link temporário da imagem (o bucket é privado). */
export function linkDaImagem(caminho: string): Promise<string | null> {
  let p = links.get(caminho)
  if (!p) {
    p = supabase.storage.from(BUCKET).createSignedUrl(caminho, 60 * 60 * 6).then(({ data }) => data?.signedUrl ?? null)
    links.set(caminho, p)
  }
  return p
}

/** Latitude e longitude de enfeite, a partir da posição no mapa. */
export function coordenadas(x: number, y: number) {
  const lat = (0.5 - y) * 180, lon = (x - 0.5) * 360
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'L' : 'O'}`
}

/** Encaixe "cobrir": a imagem ocupa a tela toda; `pan` desloca dentro do que sobra. */
export function cobrir(tela: { w: number; h: number }, img: { w: number; h: number }, pan: { x: number; y: number }) {
  const s = Math.max(tela.w / img.w, tela.h / img.h)
  const w = img.w * s, h = img.h * s
  const folgaX = w - tela.w, folgaY = h - tela.h
  const limitar = (v: number, folga: number) => Math.max(-folga / 2, Math.min(folga / 2, v))
  const px = limitar(pan.x, folgaX), py = limitar(pan.y, folgaY)
  return { w, h, ox: -folgaX / 2 + px, oy: -folgaY / 2 + py, px, py }
}
