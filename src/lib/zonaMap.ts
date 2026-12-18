// 4.3: mapa da Zona Morta Americana, uma cidade inventada. Gerado em código com
// semente fixa (sai sempre igual) e desenhado uma vez só: nada aqui anima.
// Ruas em grade levemente torta, rio com pontes, trilhos ao sul, mar ao norte.

type Pt = [number, number]

/** Recorte principal do mapa: os locais ficam dentro dele em qualquer tela. */
export const VIEW = { x: 415, y: -5, w: 800, h: 850 }
// A cidade vai além do recorte para preencher telas largas e celulares em pé.
const WORLD = { x0: -320, y0: -470, x1: 1920, y1: 1370 }
const DU = 56, DV = 44
const COS = Math.cos(-0.21), SIN = Math.sin(-0.21)

/** Cruzamento (rua i, rua j) → ponto do mapa. Aceita frações. */
function at(i: number, j: number): Pt {
  const u = i * DU, v = j * DV
  return [800 + u * COS - v * SIN + 12 * Math.sin(v / 170), 450 + u * SIN + v * COS + 9 * Math.sin(u / 190)]
}

const f = (n: number) => n.toFixed(1)
const poly = (pts: Pt[], close = false) => 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + (close ? 'Z' : '')

/** Trajeto que segue as ruas, passando pelos cruzamentos dados. */
function street(stops: Pt[]): Pt[] {
  const out: Pt[] = [at(...stops[0])]
  for (let k = 1; k < stops.length; k++) {
    const [a, b] = [stops[k - 1], stops[k]]
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2))
    for (let s = 1; s <= n; s++) out.push(at(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n))
  }
  return out
}

// Locais e rotas. Só posição: nome, ícone e texto vêm do banco (patch 34), para
// o jogador não achar no código o que ainda não descobriu.
const STOPS: Record<string, { at: Pt; via?: Pt[]; open: number }> = {
  p1: { at: [-1, 6], open: 150 },
  p2: { at: [-3, 1], via: [[-1, 6], [-1, 1], [-3, 1]], open: 130 },
  p3: { at: [5, 2], via: [[-1, 6], [-1, 4], [5, 4], [5, 2]], open: 150 },
  p4: { at: [2, -6], via: [[-1, 6], [-1, -1], [2, -1], [2, -6]], open: 175 },
}
export type Spot = { x: number; y: number; open: number; route: string | null }
export const SPOTS: Record<string, Spot> = Object.fromEntries(Object.entries(STOPS).map(([id, s]) => {
  const [x, y] = at(...s.at)
  return [id, { x, y, open: s.open, route: s.via ? poly(street(s.via)) : null }]
}))

// Semente fixa: a cidade nunca muda entre visitas.
function random(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const riverY = (x: number) => 322 + 24 * Math.sin(x / 150) + 34 * Math.sin(x / 390 + 1)
const coastY = (x: number) => 92 + 16 * Math.sin(x / 95) + 26 * Math.sin(x / 260 + 2)
const station = at(-1, 6)
const railY = (x: number) => station[1] + 30 + (x < station[0] ? 0.00042 : 0.0002) * (x - station[0]) ** 2
// 0..1: quanto a mata tomou aquela parte da cidade.
const wild = (x: number, y: number) => 0.5 + 0.28 * Math.sin(x / 140 + 1.3) * Math.cos(y / 110) + 0.22 * Math.sin((x + y) / 75)

function line(fn: (x: number) => number): Pt[] {
  const out: Pt[] = []
  for (let x = WORLD.x0; x <= WORLD.x1; x += 20) out.push([x, fn(x)])
  return out
}

export type City = { sea: string; coast: string; river: string; rail: string; streets: string; avenues: string; buildings: string; ruins: string; trees: string; dock: string }
let cached: City | null = null

export function zonaCity(): City {
  if (cached) return cached
  const rnd = random(2187)
  const buildings: string[] = [], ruins: string[] = [], trees: string[] = [], streets: string[] = [], avenues: string[] = []
  const inWorld = (p: Pt) => p[0] > WORLD.x0 && p[0] < WORLD.x1 && p[1] > WORLD.y0 && p[1] < WORLD.y1
  const onLand = (p: Pt) => inWorld(p) && p[1] > coastY(p[0]) + 10
  const R = 30

  // Ruas: param no mar; as comuns também param no rio, as avenidas cruzam (pontes).
  const road = (pt: (t: number) => Pt, big: boolean) => {
    let run: Pt[] = []
    const flush = () => { if (run.length > 1) (big ? avenues : streets).push(poly(run)); run = [] }
    for (let t = -R; t <= R; t += 0.5) {
      const p = pt(t)
      if (onLand(p) && (big || Math.abs(p[1] - riverY(p[0])) > 24)) run.push(p)
      else flush()
    }
    flush()
  }
  for (let k = -R; k <= R; k++) {
    road((t) => at(k, t), (k + 1) % 3 === 0)
    road((t) => at(t, k), (k + 1) % 5 === 0)
  }

  // Quarteirões: 1 a 4 prédios cada; onde a mata é forte, viram ruína e árvores.
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
    const c = at(i + 0.5, j + 0.5)
    if (!onLand([c[0], c[1] - 26]) || Math.abs(c[1] - riverY(c[0])) < 44 || Math.abs(c[1] - railY(c[0])) < 30) continue
    const w = wild(c[0], c[1])
    const far = Math.hypot(c[0] - 800, c[1] - 450) > 760
    const nx = far ? 1 : rnd() < 0.5 ? 2 : 3, ny = far || rnd() < 0.35 ? 1 : 2
    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
      const g = 0.04
      const u0 = i + 0.12 + (a * 0.76) / nx + g, u1 = i + 0.12 + ((a + 1) * 0.76) / nx - g * rnd()
      const v0 = j + 0.14 + (b * 0.72) / ny + g, v1 = j + 0.14 + ((b + 1) * 0.72) / ny - g * rnd()
      const roll = rnd()
      if (roll < w * 0.3) {
        const [x, y] = at((u0 + u1) / 2, (v0 + v1) / 2)
        for (let k = 0; k < (far ? 1 : 4); k++) {
          const r = 2.5 + rnd() * 4, tx = x + (rnd() - 0.5) * 20, ty = y + (rnd() - 0.5) * 16
          trees.push(`M${f(tx - r)} ${f(ty)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0`)
        }
      } else if (roll < w * 0.62) {
        // Ruína: contorno aberto, com um canto desabado.
        ruins.push(poly([at(u0 + (u1 - u0) * 0.45, v0), at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0 + (v1 - v0) * 0.55), at(u0 + (u1 - u0) * 0.7, v0 + (v1 - v0) * 0.4)]))
      } else buildings.push(poly([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], true))
    }
  }

  // Estaleiro: anel de lançamento sobre o mar, com braços até o cais.
  const [dx] = at(2, -6), dy = coastY(dx) - 18
  const ring = (r: number) => `M${f(dx - r)} ${f(dy)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`
  const arms = Array.from({ length: 12 }, (_, k) => { const t = (k * Math.PI) / 6; return `M${f(dx + 44 * Math.cos(t))} ${f(dy + 44 * Math.sin(t))}L${f(dx + 62 * Math.cos(t))} ${f(dy + 62 * Math.sin(t))}` }).join('')
  const piers = [-110, -84, 84, 110].map((o) => `M${f(dx + o - 8)} ${f(coastY(dx + o) + 8)}V${f(dy - 34)}h16V${f(coastY(dx + o) + 8)}`).join('')

  const coast = poly(line(coastY))
  cached = {
    sea: `${coast}L${WORLD.x1} ${WORLD.y0}L${WORLD.x0} ${WORLD.y0}Z`,
    coast, river: poly(line(riverY)), rail: poly(line(railY)),
    streets: streets.join(''), avenues: avenues.join(''), buildings: buildings.join(''), ruins: ruins.join(''), trees: trees.join(''),
    dock: ring(62) + ring(44) + ring(14) + arms + piers,
  }
  return cached
}
