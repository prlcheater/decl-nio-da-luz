// Gera o mapa da Zona Morta Americana (cidade inventada, semente fixa) no estilo do
// mapa da Terra: fundo preto, linhas brancas e curvas de nível, como um sonar.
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
  const ST = { x: 775, y: 752 }, HO = { x: 570, y: 445 }, CO = { x: 1135, y: 505 }, ES = { x: 890, y: 112 }
  const coastY = (x) => -245 + 22 * Math.sin(x / 95) + 30 * Math.sin(x / 260 + 2) + 46 * (fbm(x / 70, 3, 4) - 0.5)
  const riverC = (x) => 290 + 42 * Math.sin(x / 170) + 52 * Math.sin(x / 410 + 1)
  const riverW = (x) => 17 + 13 * noise(x / 120, 40)
  const riverD = (x, y) => { const s = (riverC(x + 4) - riverC(x - 4)) / 8; return Math.abs(y - riverC(x)) / Math.sqrt(1 + s * s) - riverW(x) }
  const railY = (x) => ST.y + 34 + (x < ST.x ? 0.00042 : 0.0002) * Math.max(0, Math.abs(x - ST.x) - 110) ** 2
  // 1 no centro da cidade, 0 na mata fechada.
  const city = (x, y) => clamp(1.32 - Math.hypot((x - 850) / 820, (y - 430) / 600) + 0.75 * (fbm(x / 190, y / 190, 4) - 0.5))
  const PARKS = [[915, 600, 92, 62], [420, 500, 70, 54], [1290, 560, 78, 92], [700, 215, 60, 34], [1040, 345, 64, 34], [560, 690, 50, 62], [1130, 730, 84, 46], [300, 560, 90, 70]]
  const park = (x, y) => { let m = 0; for (const [a, b, p, q] of PARKS) m = Math.max(m, 1.12 - Math.hypot((x - a) / p, (y - b) / q) + 0.5 * (noise(x / 26, y / 26) - 0.5)); return smooth(0, 0.22, m) }
  const wild = (x, y) => fbm(x / 88 + 40, y / 88 + 7, 4)

  // Bairros: cada um com a própria grade; as divisas viram avenidas.
  const DIST = [
    [800, 640, -0.21, 64, 46, 10], [570, 450, 0.12, 58, 44, 9], [1130, 500, -0.35, 60, 54, 26], [890, 130, 0.02, 92, 52, 11], [1340, 350, 0.3, 66, 46, 9], [1320, 720, -0.1, 70, 44, 8],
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
  { const p = [[-500, 840], [-320, 800], [100, 690], [390, 600], [570, 562], [700, 470], [830, 405], [980, 385], [1120, 362], [1280, 420], [1500, 405], [1920, 300], [2100, 280]]
    for (let i = 1; i < p.length - 2; i++) for (let s = 0; s < 40; s++) { const t = s / 40, f = (k) => 0.5 * (2 * p[i][k] + (p[i + 1][k] - p[i - 1][k]) * t + (2 * p[i - 1][k] - 5 * p[i][k] + 4 * p[i + 1][k] - p[i + 2][k]) * t * t + (3 * p[i][k] - p[i - 1][k] - 3 * p[i + 1][k] + p[i + 2][k]) * t ** 3); HW.push([f(0), f(1)]) } }
  const hwDist = (x, y) => { let m = 1e9; for (const p of HW) m = Math.min(m, (p[0] - x) ** 2 + (p[1] - y) ** 2); return Math.sqrt(m) }
  // Área reservada para as construções dos quatro locais.
  const reserved = (x, y, g = 0) => (Math.abs(x - ST.x) < 190 + g && y > ST.y - 52 - g && y < ST.y + 82 + g) || Math.hypot(x - HO.x, y - HO.y) < 78 + g || Math.hypot(x - CO.x, y - CO.y) < 92 + g || (Math.abs(x - ES.x) < 178 + g && Math.abs(y - ES.y) < 86 + g)

  // ---------- Chão, pixel a pixel: só linhas brancas sobre preto ----------
  const img = c.createImageData(PW, PH), px = img.data
  const relief = (x, y) => 30 * fbm(x / 210 + 5, y / 210 + 60, 4) * (1.25 - 0.75 * city(x, y)) + 5 * wild(x, y)
  const bathy = (x, y) => Math.max(0, coastY(x) - y) / 34 + 2.2 * fbm(x / 120, y / 120 + 20, 3)
  const ink = (dist, w) => clamp(w / 2 + 0.5 / K - dist, 0, 1 / K) * K // traço suave, em unidades do mapa
  const level = (f, v, x, y, w) => { const e = 1.5, g = Math.hypot(f(x + e, y) - v, f(x, y + e) - v) / e; return ink(Math.abs(v - Math.round(v)) / (g + 1e-4), w) }
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    const x = X0 + i / K, y = Y0 + j / K, sea = coastY(x) - y
    let a = 0, base = 9
    if (sea > 0) { const v = bathy(x, y); a = level(bathy, v, x, y, 0.7) * 0.13 }
    else {
      base = 15
      const rd = riverD(x, y), ur = city(x, y), n = district(x, y), edge = n.edge, d = n.d, u0 = smooth(0.24, 0.42, ur), pk = park(x, y)
      const bridge = n.vertical && edge < 9 && ur > 0.3
      if (rd < 0) {
        base = 9
        if (bridge) { base = 18; a = Math.max(ink(Math.abs(edge - 8), 1) * 0.75, ink(edge, 0.6) * 0.3) }
        else { const t = (y - riverC(x)) / riverW(x) * 2.2; a = ink(Math.abs(t - Math.round(t)) * riverW(x) / 2.2, 0.6) * 0.16 * (noise(x / 30, Math.round(t) * 7) > 0.42 ? 1 : 0) }
      } else {
        const v = relief(x, y), strong = Math.round(v) % 5 === 0
        a = level(relief, v, x, y, strong ? 1.1 : 0.7) * (strong ? 0.34 : 0.17) * (1 - 0.6 * u0)
        if (edge < 8 && u0 > 0) { base += 5 * u0; a *= 1 - u0; a = Math.max(a, ink(edge, 0.6) * 0.22 * u0) }
        a = Math.max(a, ink(Math.abs(edge - 8), 0.9) * 0.5 * u0)
        if (edge > 8 && pk < 0.5) {
          const [u, w] = local(d, x, y), mu = Math.abs(((u % d.bu) + d.bu) % d.bu - d.bu / 2), mv = Math.abs(((w % d.bv) + d.bv) % d.bv - d.bv / 2)
          a = Math.max(a, ink(Math.abs(Math.min(d.bu / 2 - mu, d.bv / 2 - mv) - 4.6), 0.6) * 0.2 * u0)
        }
        const pg = Math.abs(pk - 0.5); if (pg < 0.2) a = Math.max(a, smooth(0.2, 0, pg) * 0.22)
      }
      a = Math.max(a, ink(Math.abs(rd), 1.1) * (bridge ? 0 : 0.7))
      a = Math.max(a, ink(Math.abs(rd - 5), 0.6) * (bridge ? 0 : 0.2))
    }
    a = Math.max(a, ink(Math.abs(sea), 1.4) * 0.8, ink(Math.abs(sea - 7), 0.7) * 0.3)
    const k = (j * PW + i) * 4, v = base + (225 - base) * a
    px[k] = px[k + 1] = px[k + 2] = v; px[k + 3] = 255
  }
  c.putImageData(img, 0, 0)
  c.setTransform(K, 0, 0, K, -X0 * K, -Y0 * K)
  c.lineJoin = 'round'

  // Onde há telhado (para as árvores não nascerem em cima de tudo).
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H
  const mc = mask.getContext('2d', { willReadFrequently: true }); mc.translate(-X0, -Y0)

  // ---------- Construções ----------
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath() }
  // Todo volume vira uma peça escura com contorno branco.
  const rgb = () => 'rgb(20,21,22)'
  const hull = (pts) => {
    pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    const half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
    return [...half(pts), ...half([...pts].reverse())]
  }
  const shadow = () => {}
  const line = (a = 0.6, w = 0.8) => { c.strokeStyle = `rgba(232,234,236,${a})`; c.lineWidth = w; c.stroke() }
  const solid = (a, w) => { c.fillStyle = rgb(); c.fill(); line(a, w) }
  const quad = (d, u0, v0, u1, v1) => [world(d, u0, v0), world(d, u1, v0), world(d, u1, v1), world(d, u0, v1)]
  const ROOFS = [0]

  /** Telhado com sombra, textura e estrago. opt: h altura, col cor, ruin 0..1, moss 0..1, flat. */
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
    run(); c.strokeStyle = 'rgb(15,16,17)'; c.lineWidth = 5.5; c.stroke()
    c.setLineDash([0.8, 3]); run(); line(0.45, 4.4); c.setLineDash([])
    run(); line(0.75, 0.9)
  }
  for (let k = 0; k < 5; k++) track(k * 8.5 - 8, k === 1 ? X0 - 8 : 560, k === 1 ? X0 + W + 8 : 1050)
  const flat = (x, y, a = 0) => ({ x, y, ca: Math.cos(a), sa: Math.sin(a) })

  // ---------- Via expressa ----------
  const hw = (from, to) => {
    const p = HW.slice(from, to), run = (ox, oy) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0] + ox, q[1] + oy) : c.moveTo(q[0] + ox, q[1] + oy)) }
    c.lineCap = 'butt'
    run(0, 0); c.strokeStyle = 'rgb(205,207,209)'; c.lineWidth = 15; c.stroke(); run(0, 0); c.strokeStyle = 'rgb(24,25,26)'; c.lineWidth = 13; c.stroke()
    run(0, 0); line(0.55, 0.7)
    for (const s of [-3.2, 3.2]) { c.setLineDash([4, 5]); c.beginPath(); p.forEach((q, i) => { const n = p[Math.min(i + 1, p.length - 1)], m = p[Math.max(i - 1, 0)], l = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1, x = q[0] - (n[1] - m[1]) / l * s, y = q[1] + (n[0] - m[0]) / l * s; i ? c.lineTo(x, y) : c.moveTo(x, y) }); line(0.3, 0.5); c.setLineDash([]) }
  }
  const cutA = HW.findIndex((p) => p[0] > 862), cutB = HW.findIndex((p) => p[0] > 905)
  hw(0, cutA); hw(cutB, HW.length)
  for (let k = 0; k < 34; k++) { const p = HW[cutA + Math.floor(rnd() * (cutB - cutA))], s = R(1, 3), q = flat(p[0] + R(-9, 9), p[1] + R(-9, 9), rnd() * 3); trace(c, quad(q, -s, -s * 0.6, s, s * 0.6)); line(0.5, 0.5) }

  // Carros abandonados nas avenidas e na via expressa.
  const car = (x, y, a) => { trace(c, quad(flat(x, y, a), -1.7, -0.8, 1.7, 0.8)); c.fillStyle = 'rgba(232,234,236,0.28)'; c.fill() }
  for (let k = 0; k < 9000; k++) { const x = R(100, 1650), y = R(120, 980), n = district(x, y); if (n.edge > 1.5 && n.edge < 5.5 && city(x, y) > 0.45 && coastY(x) < y - 12 && riverD(x, y) > 4 && !reserved(x, y)) car(x, y, rnd() * 6.3) }
  for (let k = 0; k < 170; k++) { const i = 1 + Math.floor(rnd() * (HW.length - 2)); if (i > cutA - 2 && i < cutB + 2) continue; const a = Math.atan2(HW[i + 1][1] - HW[i][1], HW[i + 1][0] - HW[i][0]), s = pick([-4.6, -1.9, 1.9, 4.6]); car(HW[i][0] - Math.sin(a) * s, HW[i][1] + Math.cos(a) * s, a + R(-0.4, 0.4)) }

  const slab = (d, u0, v0, u1, v1) => { trace(c, quad(d, u0, v0, u1, v1)); c.fillStyle = 'rgb(17,18,19)'; c.fill(); line(0.42, 0.8) }
  const parking = (d, u0, v0, u1, v1) => { slab(d, u0, v0, u1, v1); for (let v = v0 + 3; v < v1 - 6; v += 13) for (let u = u0 + 3; u < u1 - 2; u += 4) { c.beginPath(); c.moveTo(...world(d, u, v)); c.lineTo(...world(d, u, v + 6)); line(0.3, 0.5); if (rnd() < 0.22) car(...world(d, u + 2, v + 3), Math.atan2(d.sa, d.ca) + Math.PI / 2) } }

  // ---------- 1. Terminal: pátio, plataformas, galpão de vidro e vagões ----------
  { const d = flat(ST.x, ST.y)
    slab(d, -150, -50, 150, 12, [112, 108, 98])
    for (const off of [1, 18]) building(d, -118, 29 + off - 4, 96, 29 + off, { h: 4, col: [140, 136, 126], flat: true, ruin: 0.2, moss: 0.4 })
    building(d, -74, -26, 74, 10, { h: 15, col: [120, 122, 120], flat: true, ruin: 0.3, moss: 0.25 })
    for (let u = -70; u < 70; u += 7) { trace(c, quad(d, u, -21, u + 5.2, 5)); if (rnd() > 0.25) line(0.45, 0.5) }
    c.strokeStyle = 'rgba(214,210,196,0.8)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(...world(d, -72, -8)); c.lineTo(...world(d, 72, -8)); c.stroke()
    building(d, -118, -30, -80, -4, { h: 11, col: [124, 92, 74], flat: true, ruin: 0.6, moss: 0.5 }); building(d, 80, -32, 128, -6, { h: 10, col: [126, 122, 110], flat: true, ruin: 0 })
    parking(d, 84, -2, 150, 10)
    for (let k = 0; k < 26; k++) { const row = Math.floor(rnd() * 5), x = ST.x + R(-230, 240), y = railY(x) + (row * 8.5 - 8) * smooth(250, 120, Math.abs(x - ST.x)), a = Math.atan2(railY(x + 5) - railY(x - 5), 10); const w = flat(x, y, a); shadow(quad(w, -8, -1.9, 8, 1.9), 2.5); c.fillStyle = rgb(pick([[116, 66, 48], [92, 98, 100], [132, 108, 68], [70, 84, 76]])); trace(c, quad(w, -8, -1.9, 8, 1.9)); c.fill(); line(0.8, 0.7) } }

  // ---------- 2. Hospital: alas em cruz, heliponto e pátio ----------
  { const d = flat(HO.x, HO.y, 0.12), white = [176, 174, 162]
    slab(d, -66, -56, 66, 56, [104, 102, 90]); parking(d, -62, 34, 10, 54)
    building(d, -56, -34, -40, 28, { h: 13, col: white, flat: true, ruin: 0.5, moss: 0.5 }); building(d, 40, -34, 56, 28, { h: 13, col: white, flat: true, ruin: 0.2, moss: 0.4 })
    building(d, -12, -50, 12, 30, { h: 18, col: white, flat: true, ruin: 0.15, moss: 0.2 }); building(d, -40, -10, 40, 8, { h: 15, col: [164, 162, 152], flat: true, ruin: 0.3, moss: 0.3 })
    const [x, y] = world(d, 39, 43); shadow(quad(d, 27, 31, 51, 55), 4); trace(mc, quad(d, 25, 29, 53, 57)); mc.fill(); c.beginPath(); c.arc(x, y, 12, 0, 7); solid(0.8, 0.9); c.strokeStyle = 'rgba(226,220,200,0.85)'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 9.5, 0, 7); c.stroke()
    c.lineWidth = 1.8; for (const [a, b, e, f] of [[-3, -5, -3, 5], [3, -5, 3, 5], [-3, 0, 3, 0]]) { c.beginPath(); c.moveTo(x + a, y + b); c.lineTo(x + e, y + f); c.stroke() } }

  // ---------- 3. Distrito comercial: galeria com átrio e torres altas ----------
  { const d = flat(CO.x, CO.y, -0.35)
    slab(d, -84, -70, 84, 70, [104, 101, 92]); parking(d, -80, 34, 0, 66)
    building(d, -46, -26, 46, 28, { h: 13, col: [150, 146, 134], flat: true, ruin: 0.5, moss: 0.35 })
    trace(c, quad(d, -34, -5, 34, 7)); solid(0.85, 0.8); for (let u = -34; u <= 34; u += 5) { c.beginPath(); c.moveTo(...world(d, u, -5)); c.lineTo(...world(d, u, 7)); line(0.5, 0.5) }
    for (const [u, v, s, h, r] of [[-70, -56, 22, 44, 0], [-36, -62, 20, 34, 0.5], [-2, -60, 24, 56, 0], [36, -60, 22, 40, 0.3], [60, -22, 22, 50, 0], [58, 14, 24, 32, 0.7], [16, 40, 24, 46, 0.2], [52, 46, 20, 28, 0], [-76, -16, 20, 36, 0.4]]) building(d, u, v, u + s, v + s, { h, col: pick([[92, 104, 110], [128, 128, 124], [78, 90, 96], [146, 140, 126]]), flat: true, ruin: r, moss: r * 0.5 }) }

  // ---------- 4. Estaleiro Orbital: anel de lançamento no centro, hangares, naves e tanques ----------
  { const d = flat(ES.x, ES.y, 0.02), [x, y] = [ES.x, ES.y]
    slab(d, -172, -82, 172, 82)
    const ship = (u, v, w, l) => { const p = [[0, -l], [w * 0.5, -l * 0.6], [w * 0.6, l * 0.5], [w * 0.95, l * 0.85], [w * 0.4, l], [-w * 0.4, l], [-w * 0.95, l * 0.85], [-w * 0.6, l * 0.5], [-w * 0.5, -l * 0.6]].map(([a, b]) => world(d, u + a, v + b)); trace(c, p); solid(0.9, 0.9); for (let k = -0.5; k < 0.9; k += 0.28) { c.beginPath(); c.moveTo(...world(d, u - w * 0.5, v + l * k)); c.lineTo(...world(d, u + w * 0.5, v + l * k)); line(0.4, 0.5) } }
    for (const [u, v] of [[-104, -38], [104, -38], [-104, 38]]) { trace(c, quad(d, u - 21, v - 33, u + 21, v + 33)); solid(0.55, 0.8); trace(c, quad(d, u - 18, v - 30, u + 18, v + 30)); line(0.25, 0.5) }
    ship(-104, -38, 12, 25); ship(104, -38, 14, 27)
    for (const [u, v] of [[-104, -44], [104, -30], [-104, 34], [-104, 50]]) { trace(c, quad(d, u - 24, v, u + 24, v + 2.6)); solid(0.75, 0.7) } // pórticos
    for (const v of [-74, -46, -18, 10, 38]) { building(d, -166, v, -134, v + 24, { h: 14, flat: false, ruin: v === 10 ? 0.6 : 0 }); if (v < 10) building(d, 134, v, 166, v + 24, { h: 14, flat: false, ruin: v === -18 ? 0.6 : 0 }) }
    for (const [u, v] of [[92, 24], [116, 24], [140, 24], [92, 50], [116, 50], [140, 50]]) { const [a, b] = world(d, u + 4, v + 4); c.beginPath(); c.arc(a, b, 9, 0, 7); solid(0.65, 0.8); c.beginPath(); c.arc(a, b, 5.5, 0, 7); line(0.3, 0.5) }
    const ring = (r, a, w) => { c.beginPath(); c.arc(x, y, r, 0, 7); line(a, w) }
    c.beginPath(); c.arc(x, y, 70, 0, 7); solid(0.9, 1.2); ring(58, 0.8, 0.9); ring(64, 0.3, 0.5); ring(44, 0.35, 0.6); ring(36, 0.5, 0.7)
    for (let k = 0; k < 48; k++) { const t = k * Math.PI / 24, r = k % 6 ? 62 : 74; c.beginPath(); c.moveTo(x + 58 * Math.cos(t), y + 58 * Math.sin(t)); c.lineTo(x + r * Math.cos(t), y + r * Math.sin(t)); line(k % 6 ? 0.4 : 0.9, k % 6 ? 0.5 : 1.4) }
    for (let k = 0; k < 8; k++) { const q = flat(x, y, k * Math.PI / 4 + Math.PI / 8); trace(c, quad(q, 36, -2.2, 58, 2.2)); solid(0.6, 0.7) } }

  // ---------- Árvores ----------
  const md = mc.getImageData(0, 0, W, H).data
  const roof = (x, y) => md[((Math.floor(y - Y0) * W + Math.floor(x - X0)) * 4 + 3)] > 0
  const trees = []
  for (let k = 0; k < 120000; k++) {
    const x = X0 + rnd() * W, y = Y0 + rnd() * H
    if (coastY(x) > y - 9) continue
    const rd = riverD(x, y); if (rd < 3) continue
    if (Math.abs(y - railY(x)) < 6 || (Math.abs(x - ST.x) < 250 && y > ST.y - 30 && y < ST.y + 60 && rnd() > 0.04)) continue
    const ur = city(x, y), w = wild(x, y), pk = park(x, y), clump = fbm(x / 34 + 80, y / 34, 3)
    let p = (1 - smooth(0.2, 0.5, ur)) * smooth(0.3, 0.52, clump + 0.1) * 0.75
    p = Math.max(p, pk * smooth(0.28, 0.55, clump + 0.08) * 0.85, smooth(0.44, 0.7, w) * 0.5, 0.05, smooth(24, 6, rd) * 0.45)
    if (district(x, y).edge < 8 && ur > 0.35) p *= 0.22
    if (reserved(x, y)) p = 0
    if (roof(x, y)) p *= reserved(x, y) ? 0 : 0.05
    if (rnd() < p) trees.push([x, y, R(1.7, 3.6) * (ur < 0.35 || pk > 0.5 ? 1.25 : 1)])
  }
  trees.sort((a, b) => a[1] - b[1])
  for (const [x, y, r] of trees) {
    // Copas na cidade; na mata fechada, só pontos, para as curvas de nível aparecerem.
    if (city(x, y) > 0.36) { c.beginPath(); c.arc(x, y, r, 0, 7); line(0.27, 0.5) }
    else if (rnd() < 0.5) { c.fillStyle = 'rgba(232,234,236,0.2)'; c.fillRect(x, y, 1, 1) }
  }

  // ---------- Saída, sem cor ----------
  c.setTransform(1, 0, 0, 1, 0, 0)
  const out = document.createElement('canvas'); out.width = PW; out.height = PH
  const o = out.getContext('2d'); o.filter = 'grayscale(1) contrast(1.08) brightness(1.3)'; o.drawImage(cv, 0, 0)
  const small = document.createElement('canvas'); small.width = PW / 2; small.height = PH / 2
  const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(out, 0, 0, PW / 2, PH / 2)
  return { big: out.toDataURL('image/webp', 0.72), small: small.toDataURL('image/webp', 0.78), trees: trees.length, buildings: jobs.length }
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
