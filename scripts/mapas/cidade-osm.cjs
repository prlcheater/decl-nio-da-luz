// Mapa de cidade a partir de um recorte real do OpenStreetMap (© colaboradores do OpenStreetMap, ODbL),
// no estilo do mapa da Terra: litoral, curvas de nível e ruas em traço fino, sem cor.
// Serve para qualquer cidade: troque a caixa (BBOX) e a semente. A posição dos locais vem de src/lib/mapas/<id>.json.
//
// 1. Baixar o recorte (uma vez), com a mesma caixa:
//    curl --data-urlencode "data=<consulta do fim deste arquivo>" https://overpass-api.de/api/interpreter -o osm.json
// 2. Gerar (numa pasta com d3-contour e playwright instalados):
//    MODULOS=<pasta>/node_modules node scripts/mapas/cidade-osm.cjs zona osm.json
const fs = require('node:fs'), path = require('node:path')
const req = (m) => require(path.join(process.env.MODULOS || 'node_modules', m))
const { contours } = req('d3-contour')
const { chromium } = req('playwright')

// Anchorage (Alasca): centro, Ship Creek, base aérea a leste e o litoral do Knik Arm.
const CIDADES = { zona: { bbox: [61.150, -149.985, 61.226, -149.790], semente: 11 } }

const [id, arquivo, saida] = process.argv.slice(2)
const raiz = path.join(__dirname, '../..')
const mapa = JSON.parse(fs.readFileSync(path.join(raiz, 'src/lib/mapas', id + '.json'), 'utf8'))
const { bbox: [S, Wl, N, E], semente } = CIDADES[id]
const { x: X0, y: Y0, w: W, h: H } = mapa.world
const osm = JSON.parse(fs.readFileSync(arquivo, 'utf8')).elements

// Projeção plana: mesma escala em x e y (km), centrada na caixa.
const kx = 111.32 * Math.cos(((S + N) / 2) * Math.PI / 180), ky = 110.57
const esc = Math.max(W / ((E - Wl) * kx), H / ((N - S) * ky))
const lon0 = (Wl + E) / 2, lat0 = (S + N) / 2
const P = ({ lon, lat }) => [X0 + W / 2 + (lon - lon0) * kx * esc, Y0 + H / 2 - (lat - lat0) * ky * esc]

let seed = semente
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const G = Array.from({ length: 4096 }, rnd)
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = (t) => t * t * (3 - 2 * t)
  const g = (a, b) => G[((b & 63) << 6) + (a & 63)]
  return (g(i, j) * (1 - s(u)) + g(i + 1, j) * s(u)) * (1 - s(v)) + (g(i, j + 1) * (1 - s(u)) + g(i + 1, j + 1) * s(u)) * s(v)
}
const fbm = (x, y) => { let t = 0, a = 0.5; for (let k = 0; k < 4; k++) { t += a * noise(x, y); x *= 2.1; y *= 2.1; a /= 2 } return t }

// ---------- Terra x água: litoral numa grade e preenchimento a partir do mar ----------
const C = 6, NX = Math.ceil(W / C) + 1, NY = Math.ceil(H / C) + 1
const agua = new Uint8Array(NX * NY) // 0 terra, 1 litoral, 2 água
const cel = (x, y) => [Math.round((x - X0) / C), Math.round((y - Y0) / C)]
const costa = osm.filter((e) => e.tags?.natural === 'coastline').map((e) => e.geometry.map(P))
for (const linha of costa) for (let k = 1; k < linha.length; k++) {
  const [a, b] = [cel(...linha[k - 1]), cel(...linha[k])], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1)
  for (let t = 0; t <= n; t++) { const i = Math.round(a[0] + (b[0] - a[0]) * t / n), j = Math.round(a[1] + (b[1] - a[1]) * t / n); if (i >= 0 && j >= 0 && i < NX && j < NY) agua[j * NX + i] = 1 }
}
// O OSM desenha o litoral com a terra à esquerda: o lado direito de cada trecho é mar.
const fila = []
for (const linha of costa) for (let k = 1; k < linha.length; k += 3) {
  const [x1, y1] = linha[k - 1], [x2, y2] = linha[k], d = Math.hypot(x2 - x1, y2 - y1) || 1
  const [i, j] = cel((x1 + x2) / 2 - ((y2 - y1) / d) * C * 2, (y1 + y2) / 2 + ((x2 - x1) / d) * C * 2)
  if (i >= 0 && j >= 0 && i < NX && j < NY && !agua[j * NX + i]) { agua[j * NX + i] = 2; fila.push(j * NX + i) }
}
while (fila.length) {
  const p = fila.pop(), i = p % NX, j = (p - i) / NX
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (j + b) * NX + i + a; if (i + a >= 0 && i + a < NX && j + b >= 0 && j + b < NY && agua[q] === 0) { agua[q] = 2; fila.push(q) } }
}

// ---------- Relevo: sobe para o leste (pé da serra), ruído suave; no mar, a profundidade ----------
const dist = new Float32Array(NX * NY).fill(1e9) // distância até o litoral (em células), duas passadas
for (let p = 0; p < NX * NY; p++) if (agua[p] === 1) dist[p] = 0
for (let pass = 0; pass < 2; pass++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
  const ii = pass ? NX - 1 - i : i, jj = pass ? NY - 1 - j : j, p = jj * NX + ii, s = pass ? 1 : -1
  if (ii + s >= 0 && ii + s < NX) dist[p] = Math.min(dist[p], dist[p + s] + 1)
  if (jj + s >= 0 && jj + s < NY) dist[p] = Math.min(dist[p], dist[p + s * NX] + 1.4)
}
const h = new Float64Array(NX * NY)
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
  const p = j * NX + i, d = Math.min(dist[p], 60) / 60
  h[p] = agua[p] === 2 ? -d : d * (0.25 + 0.9 * (i / NX) ** 1.6 + 0.55 * fbm(i / 38, j / 38))
}
const T = Array.from({ length: 30 }, (_, k) => 0.03 + k * 0.045)
const linhas = (lim) => contours().size([NX, NY]).thresholds(lim)(Array.from(h))
const caminho = (mp) => mp.coordinates.map((pol) => pol.map((r) => 'M' + r.map(([a, b]) => `${(X0 + a * C).toFixed(0)},${(Y0 + b * C).toFixed(0)}`).join('L')).join('')).join('')

// ---------- Desenho (SVG) ----------
const svg = []
svg.push(`<rect x="${X0}" y="${Y0}" width="${W}" height="${H}" fill="#060707"/>`)
// O fundo é o mar; a terra (tudo acima do nível 0) vem por cima, um pouco mais clara.
for (const c of linhas([-0.001])) svg.push(`<path d="${caminho(c)}" fill="#141517" fill-rule="evenodd"/>`)
for (const c of linhas([-0.12, -0.3, -0.55, -0.85])) svg.push(`<path d="${caminho(c)}" fill="none" stroke="#d4d4d8" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="2 8"/>`)
linhas(T).forEach((c, k) => svg.push(`<path d="${caminho(c)}" fill="none" stroke="#d4d4d8" stroke-opacity="${k % 5 === 4 ? 0.3 : 0.15}" stroke-width="${k % 5 === 4 ? 1.2 : 0.8}"/>`))
for (const l of costa) svg.push(`<path d="M${l.map((q) => q.map((v) => v.toFixed(1)).join(',')).join('L')}" fill="none" stroke="#e8eaec" stroke-opacity="0.5" stroke-width="1.3"/>`)

// Ruas por tamanho; nas pequenas, algumas somem (a cidade foi engolida pelo mato).
const ESTILO = {
  motorway: [3, 0.6], trunk: [2.6, 0.55], primary: [2.2, 0.5], secondary: [1.6, 0.42], tertiary: [1.3, 0.36],
  motorway_link: [1.3, 0.35], trunk_link: [1.2, 0.33], primary_link: [1.1, 0.3],
  residential: [0.6, 0.12], unclassified: [0.6, 0.12],
}
const traco = (g) => 'M' + g.map(P).map((q) => q.map((v) => v.toFixed(1)).join(',')).join('L')
for (const e of osm) {
  const t = e.tags ?? {}
  if (e.tags?.aeroway === 'runway') svg.push(`<path d="${traco(e.geometry)}" fill="none" stroke="#d4d4d8" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="14 6"/>`)
  else if (t.waterway) svg.push(`<path d="${traco(e.geometry)}" fill="none" stroke="#d4d4d8" stroke-opacity="0.3" stroke-width="${t.waterway === 'river' ? 2 : 1}"/>`)
  else if (t.railway) svg.push(`<path d="${traco(e.geometry)}" fill="none" stroke="#d4d4d8" stroke-opacity="0.3" stroke-width="1" stroke-dasharray="6 4"/>`)
  else if (ESTILO[t.highway]) {
    const [w, a] = ESTILO[t.highway]
    if (w < 1 && rnd() < 0.4) continue
    svg.push(`<path d="${traco(e.geometry)}" fill="none" stroke="#e8eaec" stroke-opacity="${a}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`)
  }
}
const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${X0} ${Y0} ${W} ${H}" width="${W * 1.5}" height="${H * 1.5}">${svg.join('')}</svg>`

// ---------- Saída em WebP (grande e pequena), como os outros mapas ----------
;(async () => {
  const dir = saida || path.join(raiz, 'src/assets/mapas')
  const b = await chromium.launch()
  try {
    const page = await b.newPage()
    const r = await page.evaluate(async ([doc, PW, PH]) => {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(doc))); await img.decode()
      const big = document.createElement('canvas'); big.width = PW; big.height = PH; big.getContext('2d').drawImage(img, 0, 0, PW, PH)
      const small = document.createElement('canvas'); small.width = PW / 2; small.height = PH / 2
      const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(big, 0, 0, PW / 2, PH / 2)
      return { big: big.toDataURL('image/webp', 0.72), small: small.toDataURL('image/webp', 0.78) }
    }, [doc, W * 1.5, H * 1.5])
    for (const [k, nome] of [['big', id + '.webp'], ['small', id + '-p.webp']]) {
      const buf = Buffer.from(r[k].split(',')[1], 'base64'); fs.writeFileSync(path.join(dir, nome), buf); console.log(nome, (buf.length / 1024).toFixed(0) + ' KB')
    }
  } finally { await b.close() }
})()

// Consulta do Overpass usada para a Zona Morta (troque a caixa para outra cidade):
// [out:json][timeout:90];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|motorway_link|trunk_link|primary_link|service)$"](61.150,-149.985,61.226,-149.790);way["natural"="coastline"](61.12,-150.05,61.26,-149.72);way["waterway"~"river|stream"](61.150,-149.985,61.226,-149.790);way["railway"="rail"](61.150,-149.985,61.226,-149.790);way["aeroway"="runway"](61.150,-149.985,61.226,-149.790););out geom;
