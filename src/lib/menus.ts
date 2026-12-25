import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// 5.8: o que os jogadores veem nos menus. O mestre liga e desliga no próprio menu,
// e fica gravado em `menus_visiveis` (patch 46). Menu novo: entre em PADRAO.

// 5.9: a mesa de combate não tem mais chave (sempre à mostra); Cinemáticas ganhou.
export type ChaveMenu = 'ficha' | 'lores' | 'metricas' | 'mini-jogos' | 'natal' | 'destinos' | 'cinematicas' | 'objetivos' | 'destinos3'

/** Sem o patch 46, ou sem linha no banco, vale isto (o site até a 5.7). */
export const PADRAO: Record<ChaveMenu, boolean> = {
  ficha: true, lores: true, metricas: true, 'mini-jogos': true, natal: true, destinos: false, cinematicas: true, objetivos: false, destinos3: false,
}
/** 5.12: ordem padrão dos blocos (a de antes). O mestre reordena e grava em `menus_visiveis.ordem` (patch 49). */
export const ORDEM_PADRAO: ChaveMenu[] = ['ficha', 'destinos', 'lores', 'metricas', 'cinematicas', 'objetivos', 'mini-jogos', 'natal', 'destinos3']

/** Junta a ordem gravada com a padrão: chave nova ou sem número entra no lugar padrão, depois das gravadas. */
export function ordemDe(gravada: Partial<Record<ChaveMenu, number | null>>): ChaveMenu[] {
  const pos = (c: ChaveMenu) => gravada[c] ?? 1000 + ORDEM_PADRAO.indexOf(c)
  return [...ORDEM_PADRAO].sort((a, b) => pos(a) - pos(b) || ORDEM_PADRAO.indexOf(a) - ORDEM_PADRAO.indexOf(b))
}

/** Itens na ordem escolhida pelo mestre (itens sem chave ficam no fim, na ordem em que vieram). */
export function ordenar<T extends { chave?: ChaveMenu }>(itens: T[], ordem: ChaveMenu[]): T[] {
  const idx = (i: T) => (i.chave ? ordem.indexOf(i.chave) : -1)
  return itens.map((item, n) => ({ item, n })).sort((a, b) => {
    const x = idx(a.item), y = idx(b.item)
    return (x < 0 ? 999 + a.n : x) - (y < 0 ? 999 + b.n : y)
  }).map(({ item }) => item)
}

/** Troca dois blocos de lugar. */
export function trocar(ordem: ChaveMenu[], a: ChaveMenu, b: ChaveMenu): ChaveMenu[] {
  const out = [...ordem]
  const i = out.indexOf(a), j = out.indexOf(b)
  if (i < 0 || j < 0 || i === j) return out
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

/** Submenu só aparece se o menu de cima também estiver à mostra. */
const PAI: Partial<Record<ChaveMenu, ChaveMenu>> = { natal: 'mini-jogos' }

type Estado = { carregado: boolean; online: boolean; valores: Record<ChaveMenu, boolean>; ordem: ChaveMenu[]; ordemOnline: boolean }
let atual: Estado = { carregado: false, online: false, valores: { ...PADRAO }, ordem: [...ORDEM_PADRAO], ordemOnline: false }
let gravada: Partial<Record<ChaveMenu, number | null>> = {}
const ouvintes = new Set<(e: Estado) => void>()
const publicar = (e: Estado) => { atual = e; ouvintes.forEach((f) => f(e)) }
let pedido: Promise<void> | null = null

function carregar() {
  pedido ??= (async () => {
    // Sem o patch 49 não há a coluna da ordem: lê só as chaves e fica a ordem padrão.
    let res = await supabase.from('menus_visiveis').select('chave, visivel, ordem')
    const ordemOnline = !res.error
    if (res.error) res = await supabase.from('menus_visiveis').select('chave, visivel') as typeof res
    const { data, error } = res
    const valores = { ...PADRAO }
    for (const l of (data ?? []) as { chave: string; visivel: boolean; ordem?: number | null }[]) {
      if (!(l.chave in valores)) continue
      valores[l.chave as ChaveMenu] = l.visivel
      gravada[l.chave as ChaveMenu] = l.ordem ?? null
    }
    publicar({ carregado: true, online: !error, valores, ordem: ordemDe(gravada), ordemOnline: ordemOnline && !error })
    if (error) return
    supabase.channel('menus-visiveis').on('postgres_changes', { event: '*', schema: 'public', table: 'menus_visiveis' }, ({ new: l }) => {
      const linha = l as { chave?: string; visivel?: boolean; ordem?: number | null }
      if (!linha.chave || !(linha.chave in atual.valores)) return
      const chave = linha.chave as ChaveMenu
      if ('ordem' in linha) gravada = { ...gravada, [chave]: linha.ordem ?? null }
      publicar({ ...atual, ordem: ordemDe(gravada), valores: typeof linha.visivel === 'boolean' ? { ...atual.valores, [chave]: linha.visivel } : atual.valores })
    }).subscribe()
  })()
  return pedido
}

/** Para os jogadores: este menu está à mostra? O mestre sempre entra em tudo. */
export function visivelPara(valores: Record<ChaveMenu, boolean>, chave: ChaveMenu): boolean {
  const pai = PAI[chave]
  return valores[chave] && (!pai || visivelPara(valores, pai))
}

export function useMenus() {
  const [estado, setEstado] = useState(atual)
  useEffect(() => {
    ouvintes.add(setEstado)
    void carregar()
    setEstado(atual)
    return () => { ouvintes.delete(setEstado) }
  }, [])
  /** O mestre liga ou desliga. Devolve o erro, se houver. */
  const mudar = async (chave: ChaveMenu, visivel: boolean) => {
    const antes = atual.valores[chave]
    publicar({ ...atual, valores: { ...atual.valores, [chave]: visivel } })
    const { error } = await supabase.from('menus_visiveis').upsert({ chave, visivel, updated_at: new Date().toISOString() })
    if (error) publicar({ ...atual, valores: { ...atual.valores, [chave]: antes } })
    return error?.message ?? null
  }
  /** 5.12: o mestre grava a ordem nova de todos os blocos. Devolve o erro, se houver. */
  const reordenar = async (ordem: ChaveMenu[]) => {
    const antes = { gravada, ordem: atual.ordem }
    gravada = Object.fromEntries(ordem.map((c, i) => [c, i + 1]))
    publicar({ ...atual, ordem: ordemDe(gravada) })
    const agora = new Date().toISOString()
    const { error } = await supabase.from('menus_visiveis')
      .upsert(ordem.map((chave, i) => ({ chave, visivel: atual.valores[chave], ordem: i + 1, updated_at: agora })))
    if (error) { gravada = antes.gravada; publicar({ ...atual, ordem: antes.ordem }) }
    return error?.message ?? null
  }
  return { ...estado, visivel: (c: ChaveMenu) => visivelPara(estado.valores, c), mudar, reordenar }
}
