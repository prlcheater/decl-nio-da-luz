// Gera a "foto de satélite" da Zona Morta Americana (cidade inventada, semente fixa).
// Uso: PLAYWRIGHT_MODULE=<pasta>/node_modules/playwright node scripts/gerar-zona-morta.cjs src/assets/mapas
// Sai: zona-morta.webp (telas grandes) e zona-morta-p.webp (celular).
// Coordenadas iguais às de src/lib/zonaMap.ts (WORLD e SPOTS): mudou lá, mude aqui.
const fs = require('node:fs'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

function draw() {
  const X0 = -320, Y0 = -470, W = 2240, H = 1840, K = 1.5
  const PW = W * K, PH = H * K
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH
  const c = cv.getContext('2d')

  // ---------- Acaso e ruído ----------
  let seed = 90217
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
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

  // ---------- Geografia ----------
  const ST = { x: 800, y: 722 }, HO = { x: 645, y: 528 }, CO = { x: 1092, y: 478 }, ES = { x: 855, y: 169 }
  const coastY = (x) => 95 + 22 * Math.sin(x / 95) + 30 * Math.sin(x / 260 + 2) + 46 * (fbm(x / 70, 3, 4) - 0.5) * (Math.abs(x - ES.x) < 190 ? 0.15 : 1)
  const riverC = (x) => 330 + 42 * Math.sin(x / 170) + 52 * Math.sin(x / 410 + 1)
  const riverW = (x) => 17 + 13 * noise(x / 120, 40)
  const riverD = (x, y) => { const s = (riverC(x + 4) - riverC(x - 4)) / 8; return Math.abs(y - riverC(x)) / Math.sqrt(1 + s * s) - riverW(x) }
  const railY = (x) => ST.y + 34 + (x < ST.x ? 0.00042 : 0.0002) * Math.max(0, Math.abs(x - ST.x) - 110) ** 2
  // 1 no centro da cidade, 0 na mata fechada.
  const city = (x, y) => clamp(1.32 - Math.hypot((x - 850) / 820, (y - 480) / 560) + 0.75 * (fbm(x / 190, y / 190, 4) - 0.5))
  const PARKS = [[915, 600, 92, 62], [480, 395, 88, 44], [1290, 560, 78, 92], [700, 215, 60, 34], [1010, 290, 64, 30], [560, 690, 50, 62], [1130, 730, 84, 46], [300, 560, 90, 70]]
  const park = (x, y) => { let m = 0; for (const [a, b, p, q] of PARKS) m = Math.max(m, 1.12 - Math.hypot((x - a) / p, (y - b) / q) + 0.5 * (noise(x / 26, y / 26) - 0.5)); return smooth(0, 0.22, m) }
  const wild = (x, y) => fbm(x / 88 + 40, y / 88 + 7, 4)

  // Bairros: cada um com a própria grade; as divisas viram avenidas.
  const DIST = [
    [800, 640, -0.21, 64, 46, 10], [585, 520, 0.12, 58, 44, 9], [1090, 470, -0.35, 60, 54, 26], [860, 215, 0.02, 92, 52, 11], [1340, 350, 0.3, 66, 46, 9], [1320, 720, -0.1, 70, 44, 8],
    [560, 790, 0.35, 60, 44, 8], [270, 400, -0.3, 66, 48, 8], [300, 720, 0.05, 68, 46, 7], [1000, 880, -0.42, 64, 46, 8], [500, 215, 0.2, 72, 48, 9], [1190, 180, -0.16, 78, 50, 9],
    [1600, 540, 0.1, 72, 50, 7], [790, 425, -0.06, 56, 42, 17], [760, 1010, 0.16, 70, 48, 7], [1000, 660, 0.14, 60, 44, 12], [-20, 560, 0.2, 80, 54, 6], [1650, 230, -0.2, 78, 54, 6], [1430, 1010, 0.25, 78, 50, 6], [330, 1030, -0.2, 78, 50, 6],
  ].map(([x, y, a, bu, bv, h]) => ({ x, y, a, ca: Math.cos(a), sa: Math.sin(a), bu, bv, h }))
  const warp = (x, y) => [x + 34 * (noise(x / 115, y / 115) - 0.5), y + 34 * (noise(x / 115 + 50, y / 115 + 50) - 0.5)]
  const near = { d: null, edge: 0, vertical: false }
  const district = (x, y) => {
    const [wx, wy] = warp(x, y)
    let a = null, b = null, da = 1e18, dbb = 1e18
    for (const d of DIST) { const q = (d.x - wx) ** 2 + (d.y - wy) ** 2; if (q < da) { b = a; dbb = da; a = d; da = q } else if (q < dbb) { b = d; dbb = q } }
    near.d = a; near.edge = (dbb - da) / (2 * Math.hypot(a.x - b.x, a.y - b.y)); near.vertical = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) * 1.2
    return near
  }
  const local = (d, x, y) => [(x - d.x) * d.ca + (y - d.y) * d.sa, -(x - d.x) * d.sa + (y - d.y) * d.ca]
  const world = (d, u, v) => [d.x + u * d.ca - v * d.sa, d.y + u * d.sa + v * d.ca]

  // Via expressa elevada, com um trecho desabado.
  const HW = []
  { const p = [[-500, 840], [-320, 800], [100, 690], [390, 620], [505, 470], [640, 415], [800, 396], [980, 388], [1120, 366], [1280, 420], [1500, 405], [1920, 300], [2100, 280]]
    for (let i = 1; i < p.length - 2; i++) for (let s = 0; s < 40; s++) { const t = s / 40, f = (k) => 0.5 * (2 * p[i][k] + (p[i + 1][k] - p[i - 1][k]) * t + (2 * p[i - 1][k] - 5 * p[i][k] + 4 * p[i + 1][k] - p[i + 2][k]) * t * t + (3 * p[i][k] - p[i - 1][k] - 3 * p[i + 1][k] + p[i + 2][k]) * t ** 3); HW.push([f(0), f(1)]) } }
  const hwDist = (x, y) => { let m = 1e9; for (const p of HW) m = Math.min(m, (p[0] - x) ** 2 + (p[1] - y) ** 2); return Math.sqrt(m) }
  // Área reservada para as construções dos quatro locais.
  const reserved = (x, y, g = 0) => (Math.abs(x - ST.x) < 190 + g && y > ST.y - 52 - g && y < ST.y + 82 + g) || Math.hypot(x - HO.x, y - HO.y) < 78 + g || Math.hypot(x - CO.x, y - CO.y) < 92 + g || (Math.abs(x - ES.x) < 178 + g && y < ES.y + 46 + g)

  // ---------- Chão, pixel a pixel ----------
  const img = c.createImageData(PW, PH), px = img.data
  const height = (x, y) => fbm(x / 210 + 5, y / 210 + 60, 5) * (1.15 - city(x, y))
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    const x = X0 + i / K, y = Y0 + j / K
    const fine = noise(x * 0.9, y * 0.9), mid = fbm(x / 22, y / 22, 3), sea = coastY(x) - y
    let col
    if (sea > 0) {
      const depth = smooth(0, 170, sea + 40 * (mid - 0.5))
      col = mix([58, 88, 84], [13, 29, 38], Math.sqrt(depth))
      const wave = noise(x / 13 + y / 30, y / 3.2); col = col.map((v) => v + (wave - 0.5) * 9)
      const foam = smooth(5.5, 1, Math.abs(sea - 3 - 7 * noise(x / 18, 9))) * 0.55 + smooth(0.62, 0.8, wave) * smooth(60, 5, sea) * 0.25
      col = mix(col, [172, 186, 180], foam * 0.7)
    } else {
      const ur = city(x, y), w = wild(x, y), pk = park(x, y)
      const meadow = mix([54, 68, 40], [94, 94, 58], smooth(0.35, 0.72, fbm(x / 60, y / 60 + 30, 4)))
      col = mix(meadow, [100, 90, 70], smooth(0.62, 0.8, mid) * 0.5)
      const e = 3, hh = height(x, y), sh = (height(x + e, y + e) - hh) * 26; col = col.map((v) => v * clamp(1 + sh, 0.55, 1.5))
      const n = district(x, y), edge = n.edge, d = n.d
      if (ur > 0.24) {
        // Terrenos e ruas do bairro, comidos pelo verde onde a mata avançou.
        const [u, v] = local(d, x, y)
        const mu = Math.abs(((u % d.bu) + d.bu) % d.bu - d.bu / 2), mv = Math.abs(((v % d.bv) + d.bv) % d.bv - d.bv / 2)
        const street = Math.min(d.bu / 2 - mu, d.bv / 2 - mv)
        const lot = mix([98, 94, 82], [72, 80, 54], smooth(0.38, 0.62, w + 0.25 * (mid - 0.5)))
        let ground = lot, green = smooth(0.46, 0.7, w + 0.3 * (mid - 0.5)) * 0.8
        if (street < 4.6) { ground = mix([76, 76, 74], [98, 96, 90], noise(x / 5, y / 5) * 0.6); if (street > 3.5) ground = [122, 119, 108] }
        if (edge < 8) { ground = [70, 71, 71]; green *= 0.6; if (edge > 6.8) ground = [128, 125, 114]; if (edge < 0.6) ground = [148, 142, 112] }
        const crack = Math.abs(noise(x / 7 + 90, y / 7) - 0.5) < 0.03 ? 0.75 : 1
        if (street < 4.6 || edge < 8) ground = ground.map((q) => q * crack)
        ground = mix(ground, [58, 74, 42], Math.max(green, pk * (edge < 8 ? 0.35 : 0.96)))
        col = mix(col, ground, smooth(0.24, 0.4, ur + 0.2 * (mid - 0.5)))
      }
      const path2 = Math.abs(fbm(x / 80 + 12, y / 80 + 3, 2) - 0.5)
      if (pk > 0.6 && path2 < 0.008) col = [136, 124, 96]
      col = mix(col, [146, 134, 104], smooth(13, 2, -sea + 10 * (mid - 0.5)) * 0.8) // praia
      const rd = riverD(x, y)
      if (rd < 12) {
        col = mix(col, [112, 104, 78], smooth(11, 1, rd + 9 * (mid - 0.5)) * 0.75)
        if (rd < 0) {
          const deep = smooth(0, -13, rd), flow = noise(x / 26, (y - riverC(x)) / 2.6)
          let wat = mix([72, 92, 74], [26, 47, 50], deep); wat = wat.map((v) => v + (flow - 0.5) * 12)
          if (n.vertical && edge < 8 && ur > 0.3) wat = edge > 6.6 ? [150, 146, 134] : edge < 0.6 ? [140, 134, 108] : [88, 88, 86]
          else if (n.vertical && edge < 16 && ur > 0.3) wat = wat.map((v) => v * 0.62)
          col = wat
        }
      }
    }
    const g = (fine - 0.5) * 11, k = (j * PW + i) * 4
    px[k] = col[0] + g; px[k + 1] = col[1] + g; px[k + 2] = col[2] + g; px[k + 3] = 255
  }
  c.putImageData(img, 0, 0)
  c.setTransform(K, 0, 0, K, -X0 * K, -Y0 * K)
  c.lineJoin = 'round'

  // Onde há telhado (para as árvores não nascerem em cima de tudo).
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H
  const mc = mask.getContext('2d', { willReadFrequently: true }); mc.translate(-X0, -Y0)

  // ---------- Construções ----------
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath() }
  const rgb = (a, m = 1) => `rgb(${a.map((v) => Math.round(clamp(v * m, 0, 255))).join(',')})`
  const hull = (pts) => {
    pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    const half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
    return [...half(pts), ...half([...pts].reverse())]
  }
  const shadow = (pts, h, a = 0.5) => { c.fillStyle = `rgba(6,10,12,${a})`; trace(c, hull([...pts, ...pts.map((p) => [p[0] + h * 0.75, p[1] + h * 0.6])])); c.fill() }
  const quad = (d, u0, v0, u1, v1) => [world(d, u0, v0), world(d, u1, v0), world(d, u1, v1), world(d, u0, v1)]
  const ROOFS = [[134, 130, 120], [112, 112, 110], [152, 145, 128], [92, 96, 98], [124, 92, 74], [108, 84, 70], [80, 86, 84], [142, 136, 124], [98, 106, 100]]
  const blotch = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); for (let k = 0; k < 9; k++) { const t = k / 9 * 6.283, q = r * R(0.55, 1.15); k ? c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q) : c.moveTo(x + q, y) } c.closePath(); c.fill() }

  /** Telhado com sombra, textura e estrago. opt: h altura, col cor, ruin 0..1, moss 0..1, flat. */
  function building(d, u0, v0, u1, v1, opt = {}) {
    const { h = 8, col = pick(ROOFS), ruin = 0, moss = 0, flat = Math.min(u1 - u0, v1 - v0) > 15 || rnd() < 0.5 } = opt
    const q = quad(d, u0, v0, u1, v1), uw = u1 - u0, vw = v1 - v0, tone = R(0.8, 1.1)
    shadow(q, h * (1 - ruin * 0.5))
    trace(mc, q); mc.fill()
    c.save(); trace(c, q); c.clip()
    c.fillStyle = rgb(col, tone); c.fill()
    const P = (a, b) => world(d, u0 + uw * a, v0 + vw * b)
    const L = (a, b, e, f, st, w) => { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(...P(a, b)); c.lineTo(...P(e, f)); c.stroke() }
    if (!flat) { // duas águas
      const long = uw > vw
      c.fillStyle = 'rgba(0,0,0,0.26)'; trace(c, long ? [P(0, 0.5), P(1, 0.5), P(1, 1), P(0, 1)] : [P(0.5, 0), P(1, 0), P(1, 1), P(0.5, 1)]); c.fill()
      long ? L(0, 0.5, 1, 0.5, 'rgba(255,255,255,0.28)', 0.6) : L(0.5, 0, 0.5, 1, 'rgba(255,255,255,0.28)', 0.6)
    } else {
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; trace(c, quad(d, u0 + 1.4, v0 + 1.4, u1 - 1.4, v1 - 1.4)); c.stroke()
      const n = Math.min(14, Math.floor(uw * vw / 60))
      for (let k = 0; k < n; k++) { const a = R(u0 + 2, u1 - 5), b = R(v0 + 2, v1 - 5), s = R(1.2, 3.2), m = quad(d, a, b, a + s, b + s * R(0.6, 1.4)); shadow(m, 1.6, 0.4); c.fillStyle = rgb(pick([[168, 164, 152], [70, 72, 72], [120, 120, 114]])); trace(c, m); c.fill() }
    }
    for (let k = 0; k < uw * vw / 45; k++) blotch(...P(rnd(), rnd()), R(1, 3.5), `rgba(${pick(['20,20,18', '60,48,36', '150,146,130'])},${R(0.06, 0.2)})`)
    if (ruin > 0) { // teto caído: buraco escuro com paredes e entulho
      for (let k = 0; k < 1 + ruin * 3; k++) {
        const [x, y] = P(rnd(), rnd()), r = Math.min(uw, vw) * R(0.25, 0.3 + ruin * 0.35)
        blotch(x, y, r, 'rgba(26,26,23,0.9)')
        for (let s = 0; s < 7; s++) blotch(x + R(-r, r) * 0.7, y + R(-r, r) * 0.7, R(0.5, 1.5), `rgba(${pick(['150,144,130', '100,96,86', '74,80,56'])},0.8)`)
      }
      if (ruin > 0.5) for (let s = 1; s < 4; s++) L(s / 4, 0, s / 4, R(0.4, 1), 'rgba(140,134,120,0.5)', 0.8)
    }
    for (let k = 0; k < moss * uw * vw / 14; k++) blotch(...P(rnd(), rnd()), R(1.2, 3.4), `rgba(${pick(['52,72,38', '66,84,44', '40,58,32'])},0.75)`)
    c.restore()
    c.strokeStyle = 'rgba(225,220,200,0.32)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(...q[3]); c.lineTo(...q[0]); c.lineTo(...q[1]); c.stroke()
  }

  const jobs = []
  for (const d of DIST) for (let a = -9; a < 9; a++) for (let b = -11; b < 11; b++) {
    const m = 6.2, r = [a * d.bu + m, b * d.bv + m, (a + 1) * d.bu - m, (b + 1) * d.bv - m]
    const lots = []
    const split = (u0, v0, u1, v1) => {
      const uw = u1 - u0, vw = v1 - v0, max = d.h > 15 ? 34 : 25
      if (Math.max(uw, vw) > max || (Math.max(uw, vw) > 16 && rnd() < 0.45)) { const t = R(0.36, 0.64); if (uw > vw) { split(u0, v0, u0 + uw * t, v1); split(u0 + uw * t, v0, u1, v1) } else { split(u0, v0, u1, v0 + vw * t); split(u0, v0 + vw * t, u1, v1) } } else lots.push([u0, v0, u1, v1])
    }
    split(...r)
    for (const [u0, v0, u1, v1] of lots) {
      const pts = [...quad(d, u0, v0, u1, v1), world(d, (u0 + u1) / 2, (v0 + v1) / 2)], [x, y] = pts[4]
      if (pts.some((p) => { const n = district(p[0], p[1]); return n.d !== d || n.edge < 9.5 || coastY(p[0]) > p[1] - 14 || riverD(p[0], p[1]) < 8 || Math.abs(p[1] - railY(p[0])) < 14 || hwDist(p[0], p[1]) < 13 || reserved(p[0], p[1]) })) continue
      const ur = city(x, y), w = wild(x, y)
      if (park(x, y) > 0.25 || rnd() > smooth(0.26, 0.62, ur) * (1.16 - w * 0.5)) continue
      const ruin = rnd() < 0.2 + w * 0.5 ? R(0.2, 1) : 0, g = R(0.6, 2)
      if (u1 - u0 - 2 * g < 4 || v1 - v0 - 2 * g < 4) continue
      jobs.push({ y, d, r: [u0 + g, v0 + g, u1 - g, v1 - g], h: d.h * R(0.5, 1.35) * (rnd() < 0.08 ? 1.7 : 1), ruin, moss: smooth(0.4, 0.72, w) * R(0.1, 0.9) })
    }
  }
  jobs.sort((a, b) => a.y - b.y)
  for (const j of jobs) building(j.d, ...j.r, j)

  // ---------- Trilhos ----------
  const track = (off, x0, x1) => {
    const y = (x) => railY(x) + off * smooth(250, 120, Math.abs(x - ST.x)), run = () => { c.beginPath(); for (let x = x0; x <= x1; x += 8) x === x0 ? c.moveTo(x, y(x)) : c.lineTo(x, y(x)) }
    run(); c.strokeStyle = 'rgba(96,88,74,0.75)'; c.lineWidth = 5.5; c.stroke()
    c.setLineDash([1, 2.2]); run(); c.strokeStyle = 'rgba(44,38,32,0.85)'; c.lineWidth = 4; c.stroke(); c.setLineDash([])
    run(); c.strokeStyle = 'rgba(166,156,140,0.9)'; c.lineWidth = 2.6; c.stroke(); run(); c.strokeStyle = 'rgba(62,56,48,1)'; c.lineWidth = 1.7; c.stroke()
  }
  for (let k = 0; k < 5; k++) track(k * 8.5 - 8, k === 1 ? X0 - 8 : 560, k === 1 ? X0 + W + 8 : 1050)
  const flat = (x, y, a = 0) => ({ x, y, ca: Math.cos(a), sa: Math.sin(a) })

  // ---------- Via expressa ----------
  const hw = (from, to) => {
    const p = HW.slice(from, to), run = (ox, oy) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0] + ox, q[1] + oy) : c.moveTo(q[0] + ox, q[1] + oy)) }
    c.lineCap = 'butt'
    run(7, 6); c.strokeStyle = 'rgba(6,10,12,0.5)'; c.lineWidth = 15; c.stroke()
    run(0, 0); c.strokeStyle = 'rgb(146,142,130)'; c.lineWidth = 15; c.stroke(); run(0, 0); c.strokeStyle = 'rgb(84,84,82)'; c.lineWidth = 13; c.stroke()
    run(0, 0); c.strokeStyle = 'rgb(140,135,118)'; c.lineWidth = 1.6; c.stroke(); run(0, 0); c.strokeStyle = 'rgb(84,84,82)'; c.lineWidth = 0.6; c.stroke()
    for (const s of [-3.2, 3.2]) { c.setLineDash([4, 5]); c.beginPath(); p.forEach((q, i) => { const n = p[Math.min(i + 1, p.length - 1)], m = p[Math.max(i - 1, 0)], l = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1, x = q[0] - (n[1] - m[1]) / l * s, y = q[1] + (n[0] - m[0]) / l * s; i ? c.lineTo(x, y) : c.moveTo(x, y) }); c.strokeStyle = 'rgba(205,200,180,0.5)'; c.lineWidth = 0.6; c.stroke(); c.setLineDash([]) }
  }
  const cutA = HW.findIndex((p) => p[0] > 862), cutB = HW.findIndex((p) => p[0] > 905)
  hw(0, cutA); hw(cutB, HW.length)
  for (let k = 0; k < 130; k++) { const p = HW[cutA + Math.floor(rnd() * (cutB - cutA))]; blotch(p[0] + R(-9, 9), p[1] + R(-9, 9), R(0.8, 3), rgb(pick([[140, 136, 124], [96, 94, 88], [60, 60, 56]]))) }

  // Carros abandonados nas avenidas e na via expressa.
  const car = (x, y, a) => { const d = flat(x, y, a), q = quad(d, -1.9, -0.9, 1.9, 0.9); shadow(q, 1.2, 0.5); c.fillStyle = rgb(pick([[150, 146, 138], [110, 60, 46], [64, 76, 86], [40, 42, 44], [134, 112, 72]])); trace(c, q); c.fill() }
  for (let k = 0; k < 9000; k++) { const x = R(100, 1650), y = R(120, 980), n = district(x, y); if (n.edge > 1.5 && n.edge < 5.5 && city(x, y) > 0.45 && coastY(x) < y - 12 && riverD(x, y) > 4 && !reserved(x, y)) car(x, y, rnd() * 6.3) }
  for (let k = 0; k < 170; k++) { const i = 1 + Math.floor(rnd() * (HW.length - 2)); if (i > cutA - 2 && i < cutB + 2) continue; const a = Math.atan2(HW[i + 1][1] - HW[i][1], HW[i + 1][0] - HW[i][0]), s = pick([-4.6, -1.9, 1.9, 4.6]); car(HW[i][0] - Math.sin(a) * s, HW[i][1] + Math.cos(a) * s, a + R(-0.4, 0.4)) }

  const slab = (d, u0, v0, u1, v1, col, a = 1) => { c.save(); c.globalAlpha = a; trace(c, quad(d, u0, v0, u1, v1)); c.fillStyle = rgb(col); c.fill(); c.clip(); for (let k = 0; k < (u1 - u0) * (v1 - v0) / 40; k++) blotch(...world(d, R(u0, u1), R(v0, v1)), R(1, 4), `rgba(${pick(['40,40,36', '70,84,50', '160,154,138'])},${R(0.08, 0.25)})`); c.restore() }
  const parking = (d, u0, v0, u1, v1) => { slab(d, u0, v0, u1, v1, [82, 82, 80]); c.strokeStyle = 'rgba(196,190,172,0.45)'; c.lineWidth = 0.5; for (let v = v0 + 3; v < v1 - 6; v += 13) for (let u = u0 + 3; u < u1 - 2; u += 4) { c.beginPath(); c.moveTo(...world(d, u, v)); c.lineTo(...world(d, u, v + 6)); c.stroke(); if (rnd() < 0.22) car(...world(d, u + 2, v + 3), Math.atan2(d.sa, d.ca) + Math.PI / 2) } }

  // ---------- 1. Terminal: pátio, plataformas, galpão de vidro e vagões ----------
  { const d = flat(ST.x, ST.y)
    slab(d, -150, -50, 150, 12, [112, 108, 98])
    for (const off of [1, 18]) building(d, -118, 29 + off - 4, 96, 29 + off, { h: 4, col: [140, 136, 126], flat: true, ruin: 0.2, moss: 0.4 })
    building(d, -74, -26, 74, 10, { h: 15, col: [120, 122, 120], flat: true, ruin: 0.3, moss: 0.25 })
    for (let u = -70; u < 70; u += 7) { trace(c, quad(d, u, -21, u + 5.2, 5)); c.fillStyle = `rgba(${rnd() < 0.3 ? '24,28,28' : '104,134,138'},0.75)`; c.fill() }
    c.strokeStyle = 'rgba(214,210,196,0.8)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(...world(d, -72, -8)); c.lineTo(...world(d, 72, -8)); c.stroke()
    building(d, -118, -30, -80, -4, { h: 11, col: [124, 92, 74], flat: true, ruin: 0.6, moss: 0.5 }); building(d, 80, -32, 128, -6, { h: 10, col: [126, 122, 110], flat: true, ruin: 0 })
    parking(d, 84, -2, 150, 10)
    for (let k = 0; k < 26; k++) { const row = Math.floor(rnd() * 5), x = ST.x + R(-230, 240), y = railY(x) + (row * 8.5 - 8) * smooth(250, 120, Math.abs(x - ST.x)), a = Math.atan2(railY(x + 5) - railY(x - 5), 10); const w = flat(x, y, a); shadow(quad(w, -8, -1.9, 8, 1.9), 2.5); c.fillStyle = rgb(pick([[116, 66, 48], [92, 98, 100], [132, 108, 68], [70, 84, 76]])); trace(c, quad(w, -8, -1.9, 8, 1.9)); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.5; c.stroke() } }

  // ---------- 2. Hospital: alas em cruz, heliponto e pátio ----------
  { const d = flat(HO.x, HO.y, 0.12), white = [176, 174, 162]
    slab(d, -66, -56, 66, 56, [104, 102, 90]); parking(d, -62, 34, 10, 54)
    building(d, -56, -34, -40, 28, { h: 13, col: white, flat: true, ruin: 0.5, moss: 0.5 }); building(d, 40, -34, 56, 28, { h: 13, col: white, flat: true, ruin: 0.2, moss: 0.4 })
    building(d, -12, -50, 12, 30, { h: 18, col: white, flat: true, ruin: 0.15, moss: 0.2 }); building(d, -40, -10, 40, 8, { h: 15, col: [164, 162, 152], flat: true, ruin: 0.3, moss: 0.3 })
    const [x, y] = world(d, 39, 43); shadow(quad(d, 27, 31, 51, 55), 4); trace(mc, quad(d, 25, 29, 53, 57)); mc.fill(); c.fillStyle = rgb([92, 92, 88]); c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); c.strokeStyle = 'rgba(226,220,200,0.85)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 9.5, 0, 7); c.stroke()
    c.lineWidth = 1.8; for (const [a, b, e, f] of [[-3, -5, -3, 5], [3, -5, 3, 5], [-3, 0, 3, 0]]) { c.beginPath(); c.moveTo(x + a, y + b); c.lineTo(x + e, y + f); c.stroke() } }

  // ---------- 3. Distrito comercial: galeria com átrio e torres altas ----------
  { const d = flat(CO.x, CO.y, -0.35)
    slab(d, -84, -70, 84, 70, [104, 101, 92]); parking(d, -80, 34, 0, 66)
    building(d, -46, -26, 46, 28, { h: 13, col: [150, 146, 134], flat: true, ruin: 0.5, moss: 0.35 })
    trace(c, quad(d, -34, -5, 34, 7)); c.fillStyle = 'rgba(70,104,110,0.9)'; c.fill(); c.strokeStyle = 'rgba(206,204,192,0.7)'; c.lineWidth = 0.7; for (let u = -34; u <= 34; u += 5) { c.beginPath(); c.moveTo(...world(d, u, -5)); c.lineTo(...world(d, u, 7)); c.stroke() }
    for (const [u, v, s, h, r] of [[-70, -56, 22, 44, 0], [-36, -62, 20, 34, 0.5], [-2, -60, 24, 56, 0], [36, -60, 22, 40, 0.3], [60, -22, 22, 50, 0], [58, 14, 24, 32, 0.7], [16, 40, 24, 46, 0.2], [52, 46, 20, 28, 0], [-76, -16, 20, 36, 0.4]]) building(d, u, v, u + s, v + s, { h, col: pick([[92, 104, 110], [128, 128, 124], [78, 90, 96], [146, 140, 126]]), flat: true, ruin: r, moss: r * 0.5 }) }

  // ---------- 4. Estaleiro: cais, docas secas, casco, tanques e anel de lançamento ----------
  { const d = flat(ES.x, ES.y, 0.02), shore = coastY(ES.x) - ES.y
    slab(d, -172, shore - 8, 172, 42, [118, 115, 106])
    const basin = (u0, u1, v1) => { trace(c, quad(d, u0 - 3, shore - 14, u1 + 3, v1 + 3)); c.fillStyle = rgb([150, 146, 134]); c.fill(); trace(c, quad(d, u0, shore - 16, u1, v1)); c.fillStyle = rgb([20, 38, 44]); c.fill(); trace(mc, quad(d, u0 - 3, shore - 16, u1 + 3, v1 + 3)); mc.fill(); c.fillStyle = 'rgba(0,0,0,0.4)'; trace(c, quad(d, u0, shore - 16, u0 + 6, v1)); c.fill() }
    basin(-118, -78, -4); basin(-64, -30, -14); basin(52, 96, 0)
    // Casco de nave inacabado na doca maior.
    const ship = (u, v, w, l) => { const p = [[0, -l], [w * 0.5, -l * 0.6], [w * 0.6, l * 0.5], [w * 0.95, l * 0.85], [w * 0.4, l], [-w * 0.4, l], [-w * 0.95, l * 0.85], [-w * 0.6, l * 0.5], [-w * 0.5, -l * 0.6]].map(([a, b]) => world(d, u + a, v + b)); shadow(p, 7); trace(c, p); c.fillStyle = rgb([158, 158, 150]); c.fill(); c.strokeStyle = 'rgba(40,40,38,0.7)'; c.lineWidth = 0.8; c.stroke(); for (let k = -0.5; k < 0.9; k += 0.2) { c.beginPath(); c.moveTo(...world(d, u - w * 0.5, v + l * k)); c.lineTo(...world(d, u + w * 0.5, v + l * k)); c.stroke() } blotch(...world(d, u, v + l * 0.3), w * 0.4, 'rgba(24,26,26,0.85)') }
    ship(74, shore + 34, 15, 36); ship(-98, shore + 36, 12, 28)
    // Pórticos sobre as docas.
    const crane = (u0, u1, v) => { shadow(quad(d, u0 - 5, v, u1 + 5, v + 2.6), 9, 0.4); c.fillStyle = rgb([176, 116, 62]); trace(c, quad(d, u0 - 5, v, u1 + 5, v + 2.6)); c.fill(); for (const u of [u0 - 6, u1 + 3]) { trace(c, quad(d, u, v - 4, u + 3, v + 7)); c.fill() } }
    crane(52, 96, shore + 18); crane(52, 96, shore + 52); crane(-118, -78, shore + 26); crane(-64, -30, shore + 10)
    for (const [u, w] of [[-160, 34], [-118, 36], [-74, 40], [26, 40], [74, 44], [126, 40]]) building(d, u, 10, u + w, 36, { h: 10, col: pick([[128, 124, 112], [104, 88, 74], [96, 104, 104]]), flat: false, ruin: rnd() < 0.5 ? 0.5 : 0, moss: 0.2 })
    for (const [u, v] of [[120, -22], [140, -22], [120, -2], [140, -2], [160, -12]]) { const [x, y] = world(d, u, v); c.fillStyle = 'rgba(6,10,12,0.5)'; c.beginPath(); c.arc(x + 5, y + 4, 8, 0, 7); c.fill(); c.fillStyle = rgb([164, 160, 148]); c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.strokeStyle = 'rgba(60,58,52,0.6)'; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke() }
    // Anel de lançamento no mar, ligado por um píer.
    const x = ES.x, y = coastY(ES.x) - 42
    slab(flat(x, y), -5, 0, 5, 60, [136, 132, 120])
    const ring = (r, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke() }
    c.save(); c.translate(5, 5); ring(33, 11, 'rgba(4,8,10,0.45)'); c.restore()
    ring(33, 11, rgb([128, 125, 116])); ring(33, 8, rgb([96, 97, 95])); ring(33, 0.9, 'rgba(214,206,180,0.8)')
    for (let k = 0; k < 16; k++) { const t = k * Math.PI / 8, q = flat(x + 33 * Math.cos(t), y + 33 * Math.sin(t), t); c.fillStyle = rgb(k % 4 ? [150, 146, 134] : [176, 116, 62]); trace(c, quad(q, -7, -1.2, 7, 1.2)); c.fill() }
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + Math.PI / 4; c.strokeStyle = rgb([140, 136, 124]); c.lineWidth = 2.4; c.beginPath(); c.moveTo(x + 28 * Math.cos(t), y + 28 * Math.sin(t)); c.lineTo(x + 11 * Math.cos(t), y + 11 * Math.sin(t)); c.stroke() }
    c.fillStyle = rgb([110, 108, 102]); c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); ring(8, 1.2, 'rgba(214,206,180,0.8)')
    for (const o of [-240, -210, 205, 250]) { const p = flat(ES.x + o, coastY(ES.x + o)); shadow(quad(p, -3, -46, 3, 12), 2, 0.4); slab(p, -3, -46, 3, 12, [128, 120, 100]) } }

  // ---------- Árvores ----------
  const md = mc.getImageData(0, 0, W, H).data
  const roof = (x, y) => md[((Math.floor(y - Y0) * W + Math.floor(x - X0)) * 4 + 3)] > 0
  const GREENS = [[46, 66, 36], [56, 78, 42], [38, 56, 34], [68, 84, 44], [50, 72, 46], [78, 86, 46]]
  const trees = []
  for (let k = 0; k < 250000; k++) {
    const x = X0 + rnd() * W, y = Y0 + rnd() * H
    if (coastY(x) > y - 9) continue
    const rd = riverD(x, y); if (rd < 3) continue
    if (Math.abs(y - railY(x)) < 6 || (Math.abs(x - ST.x) < 250 && y > ST.y - 30 && y < ST.y + 60 && rnd() > 0.04)) continue
    const ur = city(x, y), w = wild(x, y), pk = park(x, y), clump = fbm(x / 34 + 80, y / 34, 3)
    let p = (1 - smooth(0.2, 0.5, ur)) * smooth(0.3, 0.52, clump + 0.1) * 0.75
    p = Math.max(p, pk * smooth(0.28, 0.55, clump + 0.08) * 0.85, smooth(0.44, 0.7, w) * 0.5, 0.05, smooth(24, 6, rd) * 0.45)
    if (district(x, y).edge < 8 && ur > 0.35) p *= 0.22
    if (reserved(x, y)) p *= 0.22
    if (roof(x, y)) p *= reserved(x, y) ? 0 : 0.05
    if (rnd() < p) trees.push([x, y, R(1.7, 3.6) * (ur < 0.35 || pk > 0.5 ? 1.25 : 1)])
  }
  trees.sort((a, b) => a[1] - b[1])
  for (const [x, y, r] of trees) {
    const g = pick(GREENS), m = R(0.8, 1.2)
    c.fillStyle = 'rgba(6,12,8,0.42)'; c.beginPath(); c.arc(x + r * 0.6, y + r * 0.55, r, 0, 7); c.fill()
    c.fillStyle = rgb(g, m * 0.85); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
    c.fillStyle = rgb(g, m * 1.28); c.beginPath(); c.arc(x - r * 0.28, y - r * 0.3, r * 0.58, 0, 7); c.fill()
  }

  // ---------- Tom final: mais escuro e menos saturado, como o resto do site ----------
  c.setTransform(1, 0, 0, 1, 0, 0)
  const out = document.createElement('canvas'); out.width = PW; out.height = PH
  const o = out.getContext('2d'); o.filter = 'saturate(0.82) contrast(1.08) brightness(1.12)'; o.drawImage(cv, 0, 0)
  const small = document.createElement('canvas'); small.width = PW / 2; small.height = PH / 2
  const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(out, 0, 0, PW / 2, PH / 2)
  return { big: out.toDataURL('image/webp', 0.66), small: small.toDataURL('image/webp', 0.66), trees: trees.length, buildings: jobs.length }
}

;(async () => {
  const dir = process.argv[2]
  fs.mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  page.setDefaultTimeout(0)
  const r = await page.evaluate(draw)
  for (const [k, f] of [['big', 'zona-morta.webp'], ['small', 'zona-morta-p.webp']]) {
    const b = Buffer.from(r[k].split(',')[1], 'base64'); fs.writeFileSync(path.join(dir, f), b); console.log(f, (b.length / 1024).toFixed(0) + ' KB')
  }
  console.log('árvores', r.trees, 'prédios', r.buildings)
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
