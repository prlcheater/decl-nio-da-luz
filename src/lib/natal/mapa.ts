// Mansão do especial de Natal: paredes, móveis, pontos de ação, caminho e visão.
// Tudo em unidades do mapa (1600 × 900). Sem DOM: o desenho fica em desenho.ts.

export interface Ponto { x: number; y: number }
export type Ala = 'A' | 'B' | 'C' | 'D' | 'E'
export type Objetivo = 'ceia' | 'aquecedor' | 'estrela' | 'renas' | 'presentes'
export type Piso = 'ladrilho' | 'tabua' | 'pedra' | 'losango' | 'xadrez'
export interface Sala { nome: string; ala: Ala; x: number; y: number; w: number; h: number; piso: Piso }
export type TipoMovel = 'bancada' | 'mesa' | 'jantar' | 'estante' | 'escrivaninha' | 'cama' | 'oficina' | 'sofa' | 'arvore'
  | 'fonte' | 'baia' | 'feno' | 'caldeira' | 'painel' | 'piano' | 'aquecedor' | 'saco' | 'pilha' | 'armario'
  | 'geladeira' | 'biscoitos' | 'pinheiro' | 'aparador' | 'poltrona' | 'globo' | 'bau' | 'cartas' | 'criado' | 'brinquedos' | 'mesinha'
  | 'banco' | 'canteiro' | 'mesaEstabulo' | 'bebedouro' | 'barris' | 'violao' | 'embrulho' | 'prisao'
export interface Movel { tipo: TipoMovel; x: number; y: number; w: number; h: number }
/** x1, y1, x2, y2 */
export type Parede = readonly [number, number, number, number]

export const LARGURA = 1600
export const ALTURA = 900
export const CASA = { x: 140, y: 70, w: 1320, h: 760 }
export const PORTA = 66
/** Raio do corpo na colisão (o token é desenhado com 18). */
const CORPO = 15

export const ALAS: Ala[] = ['A', 'B', 'C', 'D', 'E']

/** Nome de cada ala, para os avisos de energia. */
export const NOME_ALA: Record<Ala, string> = {
  A: 'Cozinha e Jantar', B: 'Biblioteca e Quarto', C: 'Oficina, Árvore e Jardim', D: 'Estábulo e Porão', E: 'Hall, Música e Presentes',
}

export const SALAS: Sala[] = [
  { nome: 'Cozinha', ala: 'A', x: 140, y: 70, w: 320, h: 230, piso: 'ladrilho' },
  { nome: 'Sala de Jantar', ala: 'A', x: 460, y: 70, w: 360, h: 230, piso: 'tabua' },
  { nome: 'Biblioteca', ala: 'B', x: 820, y: 70, w: 320, h: 230, piso: 'tabua' },
  { nome: 'Quarto do Noel', ala: 'B', x: 1140, y: 70, w: 320, h: 230, piso: 'tabua' },
  { nome: 'Oficina', ala: 'C', x: 210, y: 370, w: 310, h: 190, piso: 'pedra' },
  { nome: 'Salão da Árvore', ala: 'C', x: 590, y: 370, w: 420, h: 190, piso: 'tabua' },
  { nome: 'Jardim de Inverno', ala: 'C', x: 1080, y: 370, w: 310, h: 190, piso: 'losango' },
  { nome: 'Estábulo', ala: 'D', x: 140, y: 630, w: 320, h: 200, piso: 'tabua' },
  { nome: 'Porão', ala: 'D', x: 460, y: 630, w: 240, h: 200, piso: 'pedra' },
  { nome: 'Hall', ala: 'E', x: 700, y: 630, w: 200, h: 200, piso: 'xadrez' },
  { nome: 'Sala de Música', ala: 'E', x: 900, y: 630, w: 280, h: 200, piso: 'tabua' },
  { nome: 'Sala dos Presentes', ala: 'E', x: 1180, y: 630, w: 280, h: 200, piso: 'tabua' },
]

/** Uma linha reta com vãos de porta (centro, ou centro e largura). */
function trechos(de: number, ate: number, vaos: (number | [number, number])[]) {
  const partes: [number, number][] = []
  let inicio = de
  for (const vao of vaos) {
    const [centro, largura] = typeof vao === 'number' ? [vao, PORTA] : vao
    partes.push([inicio, centro - largura / 2])
    inicio = centro + largura / 2
  }
  partes.push([inicio, ate])
  return partes
}
const horizontal = (y: number, x1: number, x2: number, ...vaos: (number | [number, number])[]): Parede[] =>
  trechos(x1, x2, vaos).map(([a, b]) => [a, y, b, y])
const vertical = (x: number, y1: number, y2: number, ...vaos: (number | [number, number])[]): Parede[] =>
  trechos(y1, y2, vaos).map(([a, b]) => [x, a, x, b])

export const PAREDES: Parede[] = [
  ...horizontal(70, 140, 1460),
  ...horizontal(300, 140, 1460, 300, 640, 1010, 1300),
  ...horizontal(370, 210, 520, 365), ...horizontal(370, 590, 1010, [800, 110]), ...horizontal(370, 1080, 1390, 1235),
  ...horizontal(560, 210, 520, 365), ...horizontal(560, 590, 1010, [800, 110]), ...horizontal(560, 1080, 1390, 1235),
  ...horizontal(630, 140, 1460, 300, 580, [800, 100], 1040, 1320),
  ...horizontal(830, 140, 1460),
  ...vertical(140, 70, 830), ...vertical(1460, 70, 830),
  ...vertical(460, 70, 300, 240), ...vertical(820, 70, 300), ...vertical(1140, 70, 300, 240),
  ...vertical(460, 630, 830, 690), ...vertical(700, 630, 830), ...vertical(900, 630, 830, 738), ...vertical(1180, 630, 830, 724),
  ...vertical(210, 370, 560), ...vertical(520, 370, 560, 465), ...vertical(590, 370, 560, 465),
  ...vertical(1010, 370, 560, 465), ...vertical(1080, 370, 560, 465), ...vertical(1390, 370, 560),
]

/** Cela no Porão. Grinch preso fica dentro; quem sai aparece na frente dela. */
export const PRISAO = { x: 526, y: 754, w: 92, h: 70 }
export const CELAS: Ponto[] = [{ x: 572, y: 792 }, { x: 549, y: 792 }, { x: 595, y: 792 }]
export const SAIDA_PRISAO: Ponto = { x: 572, y: 728 }

export const ARMARIOS: Ponto[] = [
  { x: 430, y: 90 }, { x: 848, y: 90 }, { x: 1170, y: 90 }, { x: 238, y: 541 }, { x: 1362, y: 389 }, { x: 928, y: 649 },
]

/** Onde os Grinches se escondem. Os seis primeiros são os armários. */
export const TOCAS: (Ponto & { raio: number; nome: string })[] = [
  ...ARMARIOS.map((a) => ({ ...a, raio: 48, nome: 'armário' })),
  { x: 181, y: 655, raio: 54, nome: 'feno' },
  { x: 1368, y: 150, raio: 42, nome: 'debaixo da cama' },
  { x: 782, y: 264, raio: 60, nome: 'árvore' },
  { x: 492, y: 797, raio: 56, nome: 'barris' },
  { x: 1046, y: 774, raio: 46, nome: 'atrás do piano' },
  { x: 1422, y: 804, raio: 54, nome: 'pilha de presentes' },
]

export const MOVEIS: Movel[] = [
  { tipo: 'bancada', x: 146, y: 76, w: 230, h: 26 },
  { tipo: 'mesa', x: 235, y: 164, w: 130, h: 58 },
  { tipo: 'jantar', x: 545, y: 160, w: 190, h: 72 },
  { tipo: 'aquecedor', x: 931, y: 76, w: 90, h: 24 },
  { tipo: 'estante', x: 844, y: 172, w: 110, h: 16 },
  { tipo: 'estante', x: 844, y: 228, w: 110, h: 16 },
  { tipo: 'escrivaninha', x: 1036, y: 160, w: 70, h: 40 },
  { tipo: 'cama', x: 1366, y: 78, w: 88, h: 116 },
  { tipo: 'estante', x: 220, y: 377, w: 100, h: 16 },
  { tipo: 'oficina', x: 295, y: 440, w: 140, h: 48 },
  { tipo: 'sofa', x: 604, y: 380, w: 84, h: 26 }, { tipo: 'sofa', x: 912, y: 380, w: 84, h: 26 },
  { tipo: 'sofa', x: 604, y: 524, w: 84, h: 26 }, { tipo: 'sofa', x: 912, y: 524, w: 84, h: 26 },
  { tipo: 'arvore', x: 762, y: 427, w: 76, h: 76 },
  { tipo: 'fonte', x: 1204, y: 434, w: 62, h: 62 },
  { tipo: 'feno', x: 148, y: 640, w: 66, h: 30 },
  { tipo: 'baia', x: 244, y: 752, w: 6, h: 76 }, { tipo: 'baia', x: 350, y: 752, w: 6, h: 76 },
  { tipo: 'painel', x: 478, y: 637, w: 54, h: 14 },
  { tipo: 'prisao', ...PRISAO },
  { tipo: 'feno', x: 266, y: 796, w: 66, h: 28 },
  { tipo: 'caldeira', x: 630, y: 730, w: 60, h: 74 },
  { tipo: 'piano', x: 1000, y: 700, w: 92, h: 62 },
  { tipo: 'saco', x: 1291, y: 694, w: 62, h: 56 },
  { tipo: 'pilha', x: 1392, y: 786, w: 60, h: 36 }, { tipo: 'pilha', x: 1192, y: 786, w: 60, h: 36 },
  // 5.1.1: detalhes de cada cômodo.
  { tipo: 'geladeira', x: 147, y: 136, w: 44, h: 60 }, { tipo: 'biscoitos', x: 350, y: 270, w: 50, h: 22 },
  { tipo: 'pinheiro', x: 754, y: 236, w: 56, h: 56 }, { tipo: 'aparador', x: 590, y: 77, w: 100, h: 18 },
  { tipo: 'poltrona', x: 1062, y: 84, w: 32, h: 30 }, { tipo: 'globo', x: 1046, y: 232, w: 28, h: 28 },
  { tipo: 'cartas', x: 1152, y: 144, w: 64, h: 38 }, { tipo: 'bau', x: 1382, y: 206, w: 56, h: 24 }, { tipo: 'criado', x: 1336, y: 79, w: 22, h: 22 },
  { tipo: 'brinquedos', x: 420, y: 377, w: 92, h: 18 },
  { tipo: 'mesinha', x: 918, y: 450, w: 36, h: 30 }, { tipo: 'mesinha', x: 646, y: 450, w: 36, h: 30 },
  { tipo: 'estante', x: 1117, y: 112, w: 16, h: 80 }, { tipo: 'canteiro', x: 1114, y: 377, w: 52, h: 16 },
  { tipo: 'banco', x: 1300, y: 442, w: 14, h: 48 }, { tipo: 'canteiro', x: 1136, y: 537, w: 52, h: 16 },
  { tipo: 'mesaEstabulo', x: 362, y: 638, w: 60, h: 30 }, { tipo: 'bebedouro', x: 147, y: 688, w: 22, h: 54 },
  { tipo: 'barris', x: 467, y: 772, w: 50, h: 50 }, { tipo: 'estante', x: 636, y: 638, w: 56, h: 16 },
  { tipo: 'aparador', x: 838, y: 800, w: 54, h: 20 },
  { tipo: 'violao', x: 1134, y: 640, w: 32, h: 34 }, { tipo: 'estante', x: 962, y: 806, w: 92, h: 16 },
  { tipo: 'embrulho', x: 1288, y: 798, w: 68, h: 24 }, { tipo: 'estante', x: 1438, y: 660, w: 16, h: 84 },
  ...ARMARIOS.map((a): Movel => ({ tipo: 'armario', x: a.x - 20, y: a.y - 12, w: 40, h: 24 })),
]

/** Móvel que balança em cada esconderijo: o mais próximo do ponto. */
export const MOVEL_DA_TOCA: Movel[] = TOCAS.map((t) => {
  const longe = (m: Movel) => Math.hypot(t.x - Math.max(m.x, Math.min(m.x + m.w, t.x)), t.y - Math.max(m.y, Math.min(m.y + m.h, t.y)))
  return MOVEIS.reduce((a, b) => (longe(b) < longe(a) ? b : a))
})

/** Onde cada objetivo acontece e até que distância dá para mexer nele. */
export const OBJETIVOS: Record<Objetivo, Ponto & { raio: number; ala: Ala; sala: string }> = {
  ceia: { x: 300, y: 193, raio: 88, ala: 'A', sala: 'Cozinha' },
  aquecedor: { x: 976, y: 88, raio: 66, ala: 'B', sala: 'Biblioteca' },
  estrela: { x: 800, y: 465, raio: 84, ala: 'C', sala: 'Salão da Árvore' },
  renas: { x: 298, y: 762, raio: 80, ala: 'D', sala: 'Estábulo' },
  presentes: { x: 1322, y: 722, raio: 76, ala: 'E', sala: 'Sala dos Presentes' },
}
export const LISTA_OBJETIVOS = Object.keys(OBJETIVOS) as Objetivo[]
export const DISJUNTOR = { x: 505, y: 644, raio: 60 }
/** Uma rena em cada ponta; o feno fica na baia do meio. */
export const BAIAS: Ponto[] = [{ x: 194, y: 785 }, { x: 404, y: 785 }]

export type Ferramenta = 'ingredientes' | 'chave' | 'estrela' | 'feno' | 'agulha' | 'laco'
/** O que cada conserto exige e onde se pega. `falta` completa a frase "falta ...". */
export const FERRAMENTAS: Record<Ferramenta, Ponto & { raio: number; para: Objetivo; nome: string; pegar: string; falta: string }> = {
  ingredientes: { x: 169, y: 166, raio: 62, para: 'ceia', nome: 'ingredientes', pegar: 'Pegar os ingredientes no freezer', falta: 'faltam os ingredientes do freezer' },
  chave: { x: 365, y: 464, raio: 72, para: 'aquecedor', nome: 'chave de fenda', pegar: 'Pegar a chave de fenda', falta: 'falta a chave de fenda da Oficina' },
  estrela: { x: 1347, y: 92, raio: 58, para: 'estrela', nome: 'estrela reserva', pegar: 'Pegar a estrela na gaveta', falta: 'falta a estrela reserva do Quarto do Noel' },
  feno: { x: 298, y: 806, raio: 74, para: 'renas', nome: 'feno', pegar: 'Pegar feno', falta: 'falta o feno do Estábulo' },
  agulha: { x: 1322, y: 808, raio: 54, para: 'presentes', nome: 'agulha', pegar: 'Pegar a agulha', falta: 'falta a agulha' },
  laco: { x: 1446, y: 702, raio: 54, para: 'presentes', nome: 'laço', pegar: 'Pegar o laço', falta: 'falta o laço' },
}
export const LISTA_FERRAMENTAS = Object.keys(FERRAMENTAS) as Ferramenta[]
/** Presentes caídos na sala quando o saco é rasgado. */
export const PRESENTES_CAIDOS: Ponto[] = [{ x: 1222, y: 676 }, { x: 1270, y: 758 }, { x: 1384, y: 690 }, { x: 1378, y: 762 }, { x: 1236, y: 744 }, { x: 1404, y: 730 }]

/** Alçapões só dos Grinches: cada par se liga. */
export const PASSAGENS: [Ponto, Ponto][] = [
  [{ x: 172, y: 268 }, { x: 1350, y: 528 }],
  [{ x: 1428, y: 268 }, { x: 932, y: 798 }],
]

/** Por onde as renas soltas passeiam. */
export const ESCONDERIJOS: Ponto[] = [
  { x: 175, y: 335 }, { x: 560, y: 335 }, { x: 1180, y: 335 }, { x: 1425, y: 465 }, { x: 175, y: 560 },
  { x: 470, y: 595 }, { x: 1120, y: 595 }, { x: 500, y: 110 }, { x: 1105, y: 265 }, { x: 600, y: 700 },
  { x: 750, y: 790 }, { x: 1150, y: 800 }, { x: 490, y: 535 }, { x: 715, y: 465 }, { x: 1110, y: 525 }, { x: 1230, y: 265 },
]

export const INICIO_AJUDANTES: Ponto[] = Array.from({ length: 12 }, (_, i) => ({ x: 740 + (i % 4) * 40, y: 680 + Math.floor(i / 4) * 45 }))
export const INICIO_GRINCHES: Ponto[] = [{ x: 1310, y: 525 }, { x: 240, y: 420 }, { x: 1000, y: 260 }, { x: 600, y: 270 }]

export const distancia = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y)
export const salaEm = (p: Ponto) => SALAS.find((s) => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) ?? null
export const alaEm = (p: Ponto) => salaEm(p)?.ala ?? null

/** O corpo cabe neste ponto? */
export function livre(x: number, y: number) {
  if (x < CASA.x || x > CASA.x + CASA.w || y < CASA.y || y > CASA.y + CASA.h) return false
  const folga = CORPO + 5
  for (const [x1, y1, x2, y2] of PAREDES) {
    const dx = x - Math.max(x1, Math.min(x2, x)), dy = y - Math.max(y1, Math.min(y2, y))
    if (dx * dx + dy * dy < folga * folga) return false
  }
  return !MOVEIS.some((m) => x > m.x - 12 && x < m.x + m.w + 12 && y > m.y - 12 && y < m.y + m.h + 12)
}

const CELULA = 10
const COLUNAS = LARGURA / CELULA
const LINHAS = ALTURA / CELULA
let grade: Uint8Array | null = null
function obterGrade() {
  if (grade) return grade
  grade = new Uint8Array(COLUNAS * LINHAS)
  for (let l = 0; l < LINHAS; l++) for (let c = 0; c < COLUNAS; c++) {
    if (livre((c + 0.5) * CELULA, (l + 0.5) * CELULA)) grade[l * COLUNAS + c] = 1
  }
  return grade
}
const centro = (i: number): Ponto => ({ x: ((i % COLUNAS) + 0.5) * CELULA, y: (Math.floor(i / COLUNAS) + 0.5) * CELULA })

/** Célula livre mais próxima (toque em cima de parede ou móvel). */
function celulaPerto(p: Ponto) {
  const g = obterGrade()
  let melhor = -1, menor = Infinity
  for (let i = 0; i < g.length; i++) {
    if (!g[i]) continue
    const d = distancia(centro(i), p)
    if (d < menor) { menor = d; melhor = i }
  }
  return melhor
}

export function retaLivre(a: Ponto, b: Ponto) {
  const n = Math.ceil(distancia(a, b) / 6)
  for (let i = 1; i <= n; i++) if (!livre(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false
  return true
}

/** Caminho (A*) já com as curvas desnecessárias removidas. Vazio se não houver. */
export function caminho(de: Ponto, para: Ponto): Ponto[] {
  const destino = livre(para.x, para.y) ? para : centro(celulaPerto(para))
  if (retaLivre(de, destino)) return [destino]
  const g = obterGrade(), inicio = celulaPerto(de), fim = celulaPerto(destino), alvo = centro(fim)
  const custo = new Float32Array(g.length).fill(Infinity), veio = new Int32Array(g.length).fill(-1)
  const fila: [number, number][] = [[0, inicio]] // heap binário por prioridade
  custo[inicio] = 0
  const trocar = (a: number, b: number) => { const t = fila[a]; fila[a] = fila[b]; fila[b] = t }
  while (fila.length) {
    const atual = fila[0][1], ultimo = fila.pop()!
    if (fila.length) {
      fila[0] = ultimo
      for (let i = 0; ;) {
        const e = 2 * i + 1, d = e + 1
        let m = i
        if (e < fila.length && fila[e][0] < fila[m][0]) m = e
        if (d < fila.length && fila[d][0] < fila[m][0]) m = d
        if (m === i) break
        trocar(i, m); i = m
      }
    }
    if (atual === fim) break
    for (const [dc, dl] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = atual + dc + dl * COLUNAS
      if (!g[i] || (dc && dl && (!g[atual + dc] || !g[atual + dl * COLUNAS]))) continue
      const novo = custo[atual] + (dc && dl ? 14.142 : 10)
      if (novo >= custo[i]) continue
      custo[i] = novo; veio[i] = atual
      fila.push([novo + distancia(centro(i), alvo), i])
      for (let k = fila.length - 1; k > 0;) {
        const pai = (k - 1) >> 1
        if (fila[pai][0] <= fila[k][0]) break
        trocar(k, pai); k = pai
      }
    }
  }
  if (veio[fim] < 0 && fim !== inicio) return []
  const pontos: Ponto[] = [destino]
  for (let i = fim; i !== inicio && i >= 0; i = veio[i]) pontos.push(centro(i))
  pontos.reverse()
  const rota: Ponto[] = []
  let base = de
  for (let i = 0; i < pontos.length;) {
    let j = i
    while (j + 1 < pontos.length && retaLivre(base, pontos[j + 1])) j++
    rota.push(pontos[j]); base = pontos[j]; i = j + 1
  }
  return rota
}

/** Distância até a primeira parede na direção dada. */
function raio(x: number, y: number, dx: number, dy: number, maximo: number) {
  let t = maximo
  for (const [x1, y1, x2, y2] of PAREDES) {
    if (y1 === y2) {
      if (dy === 0) continue
      const k = (y1 - y) / dy, px = x + dx * k
      if (k > 0 && k < t && px >= x1 && px <= x2) t = k
    } else {
      if (dx === 0) continue
      const k = (x1 - x) / dx, py = y + dy * k
      if (k > 0 && k < t && py >= y1 && py <= y2) t = k
    }
  }
  return t
}

export function enxerga(de: Ponto, para: Ponto, alcance: number) {
  const d = distancia(de, para)
  if (d > alcance) return false
  return d < 1 || raio(de.x, de.y, (para.x - de.x) / d, (para.y - de.y) / d, d) >= d
}

/** Área vista a partir do ponto, cortada pelas paredes. */
export function visao(de: Ponto, alcance: number): Ponto[] {
  const angulos: number[] = []
  for (let i = 0; i < 90; i++) angulos.push((i / 90) * Math.PI * 2)
  for (const [x1, y1, x2, y2] of PAREDES) for (const [x, y] of [[x1, y1], [x2, y2]]) {
    if (Math.hypot(x - de.x, y - de.y) > alcance) continue
    const a = (Math.atan2(y - de.y, x - de.x) + Math.PI * 2) % (Math.PI * 2)
    angulos.push(a - 0.0004, a, a + 0.0004)
  }
  return angulos.sort((a, b) => a - b).map((a) => {
    const dx = Math.cos(a), dy = Math.sin(a), t = raio(de.x, de.y, dx, dy, alcance)
    return { x: de.x + dx * t, y: de.y + dy * t }
  })
}
