// Setores da Terra que têm mapa próprio. Para criar outro, siga o guia
// "notas de atualização/COMO-CRIAR-MAPA.md".
// O JSON guarda só posição e raio da névoa: nome, ícone e texto dos locais vêm do
// banco, para o jogador não achar no código o que ainda não descobriu.
import zona from '@/lib/mapas/zona.json'
import zonaBig from '@/assets/mapas/zona.webp'
import zonaSmall from '@/assets/mapas/zona-p.webp'

/** false: Destinos (antigo Navegador) some do menu dos jogadores e não abre nem pelo link. O mestre sempre vê. */
export const NAVEGADOR_ABERTO: boolean = false

export type Spot = { x: number; y: number; open: number }
export type Box = { x: number; y: number; w: number; h: number }
export type Setor = {
  /** Recorte que sempre cabe na tela; os locais ficam dentro dele. */
  view: Box
  /** Área coberta pela imagem, maior que o recorte para preencher qualquer tela. */
  world: Box
  spots: Record<string, Spot>
  big: string
  small: string
  /** false: só o mestre entra; o jogador vê "indisponível no momento". */
  liberado: boolean
}

export const SETORES: Record<string, Setor | undefined> = {
  zona: { ...zona, big: zonaBig, small: zonaSmall, liberado: true },
}
