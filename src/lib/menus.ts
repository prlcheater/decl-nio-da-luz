import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// 5.8: o que os jogadores veem nos menus. O mestre liga e desliga no próprio menu,
// e fica gravado em `menus_visiveis` (patch 46). Menu novo: entre em PADRAO.

// 5.9: a mesa de combate não tem mais chave (sempre à mostra); Cinemáticas ganhou.
export type ChaveMenu = 'ficha' | 'lores' | 'metricas' | 'mini-jogos' | 'natal' | 'destinos' | 'cinematicas' | 'objetivos'

/** Sem o patch 46, ou sem linha no banco, vale isto (o site até a 5.7). */
export const PADRAO: Record<ChaveMenu, boolean> = {
  ficha: true, lores: true, metricas: true, 'mini-jogos': true, natal: true, destinos: false, cinematicas: true, objetivos: false,
}
/** Submenu só aparece se o menu de cima também estiver à mostra. */
const PAI: Partial<Record<ChaveMenu, ChaveMenu>> = { natal: 'mini-jogos' }

type Estado = { carregado: boolean; online: boolean; valores: Record<ChaveMenu, boolean> }
let atual: Estado = { carregado: false, online: false, valores: { ...PADRAO } }
const ouvintes = new Set<(e: Estado) => void>()
const publicar = (e: Estado) => { atual = e; ouvintes.forEach((f) => f(e)) }
let pedido: Promise<void> | null = null

function carregar() {
  pedido ??= (async () => {
    const { data, error } = await supabase.from('menus_visiveis').select('chave, visivel')
    const valores = { ...PADRAO }
    for (const l of (data ?? []) as { chave: string; visivel: boolean }[]) if (l.chave in valores) valores[l.chave as ChaveMenu] = l.visivel
    publicar({ carregado: true, online: !error, valores })
    if (error) return
    supabase.channel('menus-visiveis').on('postgres_changes', { event: '*', schema: 'public', table: 'menus_visiveis' }, ({ new: l }) => {
      const linha = l as { chave?: string; visivel?: boolean }
      if (linha.chave && linha.chave in atual.valores && typeof linha.visivel === 'boolean') publicar({ ...atual, valores: { ...atual.valores, [linha.chave]: linha.visivel } })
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
  return { ...estado, visivel: (c: ChaveMenu) => visivelPara(estado.valores, c), mudar }
}
