// 4.3: geometria do mapa da Zona Morta Americana. O cenário é uma imagem pronta
// (src/assets/mapas), gerada por scripts/gerar-zona-morta.cjs nestas mesmas
// coordenadas: se mudar WORLD ou SPOTS aqui, mude lá e gere de novo.

/** Recorte principal do mapa: os locais ficam dentro dele em qualquer tela. */
export const VIEW = { x: 415, y: -5, w: 800, h: 850 }
/** Área coberta pela imagem: passa do recorte para preencher qualquer tela. */
export const WORLD = { x: -320, y: -470, w: 2240, h: 1840 }

// Só posição e raio da abertura na névoa: nome, ícone e texto vêm do banco
// (patch 34), para o jogador não achar no código o que ainda não descobriu.
export type Spot = { x: number; y: number; open: number }
export const SPOTS: Record<string, Spot> = {
  p1: { x: 800, y: 722, open: 190 },
  p2: { x: 645, y: 528, open: 150 },
  p3: { x: 1092, y: 478, open: 165 },
  p4: { x: 855, y: 169, open: 215 },
}
