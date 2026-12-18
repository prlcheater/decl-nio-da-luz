// Base dos mapas de setor: desenha em preto e branco, estilo sonar, e salva em WebP.
// Cada setor é um arquivo ao lado (ex.: zona.cjs). Guia: "notas de atualização/COMO-CRIAR-MAPA.md".
// Uso: PLAYWRIGHT_MODULE=<pasta>/node_modules/playwright node scripts/mapas/zona.cjs [pasta de saída]
const fs = require('node:fs'), path = require('node:path')

// Roda dentro do navegador (só pode usar o que recebe por parâmetro).
function kit(mapa, semente) {
  const { x: X0, y: Y0, w: W, h: H } = mapa.world, K = 1.5
  const PW = W * K, PH = H * K
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH
  const c = cv.getContext('2d')

  // ---------- Acaso (sempre igual para a mesma semente) e ruído ----------
  let seed = semente
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const R = (a, b) => a + rnd() * (b - a)
  const pick = (a) => a[Math.floor(rnd() * a.length)]
  const G = new Float32Array(65536); for (let i = 0; i < 65536; i++) G[i] = rnd()
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    const a = i & 255, b = (i + 1) & 255, p = (j & 255) << 8, q = ((j + 1) & 255) << 8
    return (G[p + a] * (1 - u) + G[p + b] * u) * (1 - v) + (G[q + a] * (1 - u) + G[q + b] * u) * v
  }
  const fbm = (x, y, o) => { let s = 0, a = 0.5, n = 0; for (let k = 0; k < o; k++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7 } return s / n }
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

  // ---------- Peças: d é um referencial girado; u,v são as coordenadas dentro dele ----------
  const flat = (x, y, a = 0) => ({ x, y, ca: Math.cos(a), sa: Math.sin(a) })
  const local = (d, x, y) => [(x - d.x) * d.ca + (y - d.y) * d.sa, -(x - d.x) * d.sa + (y - d.y) * d.ca]
  const world = (d, u, v) => [d.x + u * d.ca - v * d.sa, d.y + u * d.sa + v * d.ca]
  const quad = (d, u0, v0, u1, v1) => [world(d, u0, v0), world(d, u1, v0), world(d, u1, v1), world(d, u0, v1)]
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath() }

  // Onde há telhado (para as árvores não nascerem em cima).
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H
  const mc = mask.getContext('2d', { willReadFrequently: true }); mc.translate(-X0, -Y0)

  const line = (a = 0.6, w = 0.8) => { c.strokeStyle = `rgba(232,234,236,${a})`; c.lineWidth = w; c.stroke() }
  /** Peça escura com contorno branco (a: opacidade, w: espessura). */
  const solid = (a, w) => { c.fillStyle = 'rgb(20,21,22)'; c.fill(); line(a, w) }
  /** Fecha uma área para árvores sem desenhar nada. */
  const block = (pts) => { trace(mc, pts); mc.fill() }

  /** Prédio. h: altura (mais alto = mais claro); ruin 0..1 (acima de 0.35 sai em ruína); flat: laje ou telhado de duas águas. */
  function building(d, u0, v0, u1, v1, opt = {}) {
    const { h = 8, ruin = 0, flat = Math.min(u1 - u0, v1 - v0) > 15 || rnd() < 0.5 } = opt
    const q = quad(d, u0, v0, u1, v1), uw = u1 - u0, vw = v1 - v0, a = clamp(0.36 + h / 60, 0.36, 0.85)
    const P = (s, t) => world(d, u0 + uw * s, v0 + vw * t)
    trace(mc, q); mc.fill()
    trace(c, q); c.fillStyle = `rgb(${[0, 0, 0].map(() => Math.round(20 + Math.min(h, 40) * 0.55)).join(',')})`; c.fill()
    const cut = (s0, t0, s1, t1, o, w) => { c.beginPath(); c.moveTo(...P(s0, t0)); c.lineTo(...P(s1, t1)); line(o, w) }
    if (ruin > 0.35) { // contorno interrompido e paredes soltas
      c.beginPath(); c.moveTo(...P(R(0.3, 0.6), 0)); c.lineTo(...P(0, 0)); c.lineTo(...P(0, 1)); c.lineTo(...P(R(0.5, 1), 1)); line(a, 0.8)
      c.beginPath(); c.moveTo(...P(1, R(0.2, 0.5))); c.lineTo(...P(1, R(0.7, 0.95))); line(a, 0.8)
      cut(0, R(0.3, 0.7), R(0.2, 0.6), R(0.3, 0.7), a * 0.6, 0.6); if (uw * vw > 160) cut(R(0.3, 0.7), 1, R(0.3, 0.7), R(0.3, 0.7), a * 0.6, 0.6)
      return
    }
    trace(c, q); line(a, h > 24 ? 1.1 : 0.8)
    if (!flat) { uw > vw ? cut(0, 0.5, 1, 0.5, a * 0.5, 0.5) : cut(0.5, 0, 0.5, 1, a * 0.5, 0.5); return }
    if (Math.min(uw, vw) > 7) { trace(c, quad(d, u0 + 1.8, v0 + 1.8, u1 - 1.8, v1 - 1.8)); line(a * 0.4, 0.5) }
    for (let k = 0; k < Math.min(6, Math.floor(uw * vw / 110)); k++) { const s = R(u0 + 3, u1 - 6), t = R(v0 + 3, v1 - 6), z = R(1.5, 3.2); trace(c, quad(d, s, t, s + z, t + z)); line(a * 0.55, 0.5) }
  }
  const car = (x, y, a) => { trace(c, quad(flat(x, y, a), -1.7, -0.8, 1.7, 0.8)); c.fillStyle = 'rgba(232,234,236,0.28)'; c.fill() }
  const slab = (d, u0, v0, u1, v1) => { trace(c, quad(d, u0, v0, u1, v1)); c.fillStyle = 'rgb(17,18,19)'; c.fill(); line(0.42, 0.8) }
  const parking = (d, u0, v0, u1, v1) => { slab(d, u0, v0, u1, v1); for (let v = v0 + 3; v < v1 - 6; v += 13) for (let u = u0 + 3; u < u1 - 2; u += 4) { c.beginPath(); c.moveTo(...world(d, u, v)); c.lineTo(...world(d, u, v + 6)); line(0.3, 0.5); if (rnd() < 0.22) car(...world(d, u + 2, v + 3), Math.atan2(d.sa, d.ca) + Math.PI / 2) } }
  /** Nave vista de cima. w: largura, l: meio comprimento. */
  const ship = (d, u, v, w, l) => { const p = [[0, -l], [w * 0.5, -l * 0.6], [w * 0.6, l * 0.5], [w * 0.95, l * 0.85], [w * 0.4, l], [-w * 0.4, l], [-w * 0.95, l * 0.85], [-w * 0.6, l * 0.5], [-w * 0.5, -l * 0.6]].map(([a, b]) => world(d, u + a, v + b)); trace(c, p); solid(0.9, 0.9); for (let k = -0.5; k < 0.9; k += 0.28) { c.beginPath(); c.moveTo(...world(d, u - w * 0.5, v + l * k)); c.lineTo(...world(d, u + w * 0.5, v + l * k)); line(0.4, 0.5) } }
  const ring = (x, y, r, a, w) => { c.beginPath(); c.arc(x, y, r, 0, 7); line(a, w) }

  // ---------- Chão, pixel a pixel ----------
  const ink = (dist, w) => clamp(w / 2 + 0.5 / K - dist, 0, 1 / K) * K // traço suave, em unidades do mapa
  const level = (f, v, x, y, w) => { const e = 1.5, g = Math.hypot(f(x + e, y) - v, f(x, y + e) - v) / e; return ink(Math.abs(v - Math.round(v)) / (g + 1e-4), w) }
  /** ground((x, y) => [tom de fundo 0..255, quanto de linha branca 0..1]) — chame antes das construções. */
  const ground = (fn) => {
    const img = c.createImageData(PW, PH), px = img.data
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
      const [base, a] = fn(X0 + i / K, Y0 + j / K), k = (j * PW + i) * 4
      px[k] = px[k + 1] = px[k + 2] = base + (225 - base) * a; px[k + 3] = 255
    }
    c.putImageData(img, 0, 0)
    c.setTransform(K, 0, 0, K, -X0 * K, -Y0 * K)
    c.lineJoin = 'round'
  }
  /** Depois das construções: devolve um teste "tem telhado aqui?". */
  const roofs = () => { const md = mc.getImageData(0, 0, W, H).data; return (x, y) => md[((Math.floor(y - Y0) * W + Math.floor(x - X0)) * 4 + 3)] > 0 }

  // ---------- Saída, sem cor ----------
  const output = () => {
    c.setTransform(1, 0, 0, 1, 0, 0)
    const out = document.createElement('canvas'); out.width = PW; out.height = PH
    const o = out.getContext('2d'); o.filter = 'grayscale(1) contrast(1.08) brightness(1.3)'; o.drawImage(cv, 0, 0)
    const small = document.createElement('canvas'); small.width = PW / 2; small.height = PH / 2
    const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(out, 0, 0, PW / 2, PH / 2)
    return { big: out.toDataURL('image/webp', 0.72), small: small.toDataURL('image/webp', 0.78) }
  }

  return { c, X0, Y0, W, H, rnd, R, pick, noise, fbm, clamp, smooth, ink, level, flat, local, world, quad, trace, line, solid, block, building, car, slab, parking, ship, ring, ground, roofs, output }
}

/** Gera o mapa do setor a partir de src/lib/mapas/<id>.json e da função que desenha a cena. */
async function gerar(id, semente, cena) {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const raiz = path.join(__dirname, '../..')
  const dir = process.argv[2] || path.join(raiz, 'src/assets/mapas')
  const mapa = JSON.parse(fs.readFileSync(path.join(raiz, 'src/lib/mapas', id + '.json'), 'utf8'))
  fs.mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const r = await page.evaluate(`(${cena})((${kit})(${JSON.stringify(mapa)}, ${semente}), ${JSON.stringify(mapa.spots)})`)
    for (const [k, nome] of [['big', id + '.webp'], ['small', id + '-p.webp']]) {
      const b = Buffer.from(r[k].split(',')[1], 'base64')
      fs.writeFileSync(path.join(dir, nome), b)
      console.log(nome, (b.length / 1024).toFixed(0) + ' KB')
    }
  } finally { await browser.close() }
}

module.exports = { gerar }
