// Gera src/lib/terraMap.ts. Rodar numa pasta à parte com: npm i world-atlas@2 topojson-client d3-geo@3 d3-contour
// e então: node gerar-mapa-terra.mjs <caminho>/src/lib/terraMap.ts  (leva ~1 min)
import fs from 'fs'
import { feature } from 'topojson-client'
import { geoConicConformal, geoPath, geoIdentity } from 'd3-geo'
import { contours } from 'd3-contour'

const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-10m.json', 'utf8'))
const world = feature(topo, topo.objects.land)
// só os polígonos do Alasca/Yukon/Chukotka (sem Antártida, que inverte o par-ímpar)
const inBox = ([lon, lat]) => (lon < -120 || lon > 165) && lat > 48 && lat < 78
const polys = world.features.flatMap((f) => f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]).filter((p) => p[0].some(inBox))
const land = { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: polys } }
const X0 = -300, Y0 = -200, W = 2240, H = 1260
// Denali (63.07 N, 151.0 W) cai sobre a Última Cidade (820, 430).
const proj = geoConicConformal().parallels([58, 68]).rotate([151, 0]).center([0, 63.07]).scale(3300).translate([820, 430])
  .clipExtent([[X0 - 2, Y0 - 2], [X0 + W + 2, Y0 + H + 2]])
const coast = geoPath(proj).digits(0)(land)
// anéis do litoral já projetados (o path do d3 só usa M/L/Z) para teste par-ímpar em tela
const rings = coast.split('M').filter(Boolean).map((r) => r.replace(/Z/g, '').split('L').map((p) => p.split(',').map(Number)))
const onLand = (x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [px, py] = r[j]; if ((b > y) !== (py > y) && x < (px - a) * (y - b) / (py - b) + a) c = !c } return c }

// relevo: cordilheiras reais aproximadas + ruído suave, só sobre a terra
const CELL = 6, NX = Math.ceil(W / CELL) + 1, NY = Math.ceil(H / CELL) + 1
const ranges = [
  { pts: [[-156, 60.8], [-153, 61.8], [-151, 63.07], [-147, 63.4], [-143, 62.8], [-141, 62.2]], amp: 1.0, w: 55 }, // Cordilheira do Alasca
  { pts: [[-163, 68.4], [-156, 68.2], [-150, 68.3], [-144, 68.6], [-141, 69.2]], amp: 0.6, w: 60 },                 // Brooks
  { pts: [[-150, 60.2], [-145, 61.2], [-141, 60.8]], amp: 0.7, w: 45 },                                              // Chugach
  { pts: [[-158, 57.5], [-155, 58.6], [-153, 59.8]], amp: 0.5, w: 35 },                                              // Aleutas / península
].map((r) => ({ ...r, xy: r.pts.map((p) => proj(p)) }))
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) }
let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
const G = 24, grid = Array.from({ length: (G + 2) * (G + 2) }, rnd)
const vn = (x, y) => { const gx = x / W * G, gy = y / H * G, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j; const s = (t) => t * t * (3 - 2 * t); const g = (a, b) => grid[(b % (G + 1)) * (G + 2) + (a % (G + 1))]; return (g(i, j) * (1 - s(fx)) + g(i + 1, j) * s(fx)) * (1 - s(fy)) + (g(i, j + 1) * (1 - s(fx)) + g(i + 1, j + 1) * s(fx)) * s(fy) }
const h = new Float64Array(NX * NY)
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
  const x = X0 + i * CELL, y = Y0 + j * CELL
  if (!onLand(x, y)) { h[j * NX + i] = 0; continue }
  let v = 0.12 + 0.18 * vn(x - X0, y - Y0) + 0.1 * vn((x - X0) * 2.3, (y - Y0) * 2.3)
  for (const r of ranges) { let d = Infinity; for (let k = 0; k < r.xy.length - 1; k++) d = Math.min(d, segDist(x, y, r.xy[k], r.xy[k + 1])); v += r.amp * Math.exp(-(d * d) / (2 * r.w * r.w)) * (0.75 + 0.5 * vn((x - X0) * 3, (y - Y0) * 3)) }
  h[j * NX + i] = v
}
// suaviza (borda da terra deixa de ser serrilhada)
for (let pass = 0; pass < 3; pass++) { const c = h.slice(); for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) { let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += c[(j + b) * NX + i + a]; h[j * NX + i] = s / 9 } }
let mx = 0; for (const v of h) mx = Math.max(mx, v); const T = Array.from({ length: 15 }, (_, k) => 0.16 + k * (mx * 0.97 - 0.16) / 14)
const tr = geoPath(geoIdentity().scale(CELL).translate([X0, Y0])).digits(0)
const iso = contours().size([NX, NY]).thresholds(T)(Array.from(h)).map((c, k) => ({ d: tr(c), index: k % 5 === 4 })).filter((c) => c.d)
const out = `// GERADO por script (Natural Earth 1:10m + relevo aproximado das cordilheiras do Alasca).
// Litoral real projetado em cônica conforme; Denali cai sobre a Última Cidade (820, 430).
// Não editar à mão: é só desenho estático no viewBox 300..1360 × 120..840.
export const TERRA_COAST = ${JSON.stringify(coast)}
export const TERRA_CONTOURS: { d: string; index: boolean }[] = ${JSON.stringify(iso)}
`
fs.writeFileSync(process.argv[2], out)
console.log('max', mx.toFixed(2), 'coastKB', (coast.length/1024).toFixed(0), 'KB', (out.length / 1024).toFixed(0), 'contours', iso.length)
