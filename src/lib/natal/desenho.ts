// Desenho do Declínio do Natal em canvas 2D. O cenário parado é pintado uma vez só;
// a cada quadro entram apenas os objetos que mudam, os tokens e a escuridão.
import { ALCANCE, TEMPOS, type Partida, type Token } from './motor'
import {
  ALTURA, BAIAS, CASA, DISJUNTOR, FERRAMENTAS, LARGURA, LISTA_FERRAMENTAS, MOVEIS, MOVEL_DA_TOCA, OBJETIVOS, PAREDES, PASSAGENS, PRESENTES_CAIDOS, PRISAO,
  SALAS, TOCAS, distancia, visao, type Ala, type Ferramenta, type Movel, type Objetivo, type Piso, type Ponto,
} from './mapa'

type C = CanvasRenderingContext2D
const VERMELHO = '#d7263d', VERDE = '#1f8f5f', OURO = '#f5c65b', NEVE = '#3d5180'
/** Sorteio fixo por índice: espalha os flocos sem formar fileiras. */
const acaso = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v) }
export const COR_ALA: Record<Ala, string> = { A: '#f5a65b', B: '#7fa8ff', C: '#ff7f93', D: '#d9b779', E: '#6fdc9c' }
const CHAO: Record<Piso, [string, string]> = {
  ladrilho: ['#3d4b63', '#465672'], tabua: ['#4a3436', '#543c3d'], pedra: ['#333b52', '#3b455f'],
  losango: ['#24504a', '#2b5d55'], xadrez: ['#5a2734', '#6b3040'],
}

function caixa(c: C, x: number, y: number, w: number, h: number, cor: string | CanvasGradient, r = 3) {
  c.fillStyle = cor
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill()
}
function bola(c: C, x: number, y: number, r: number, cor: string | CanvasGradient) {
  c.fillStyle = cor
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
}
function poligono(c: C, pontos: number[], cor: string) {
  c.fillStyle = cor
  c.beginPath()
  for (let i = 0; i < pontos.length; i += 2) c.lineTo(pontos[i], pontos[i + 1])
  c.closePath(); c.fill()
}
function linha(c: C, cor: string, largura: number, ...p: number[]) {
  c.strokeStyle = cor; c.lineWidth = largura
  c.beginPath(); c.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  c.stroke()
}
function brilho(c: C, x: number, y: number, r: number, cor: string, forca: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, cor); g.addColorStop(1, 'transparent')
  c.save(); c.globalAlpha *= forca; c.globalCompositeOperation = 'lighter'
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore()
}

function presente(c: C, x: number, y: number, t: number, cor: string, fita: string) {
  caixa(c, x - t / 2, y - t / 2, t, t, cor, 2)
  c.fillStyle = fita
  c.fillRect(x - t * 0.09, y - t / 2, t * 0.18, t); c.fillRect(x - t / 2, y - t * 0.09, t, t * 0.18)
  poligono(c, [x, y, x - t * 0.3, y - t * 0.24, x - t * 0.3, y + t * 0.1], fita)
  poligono(c, [x, y, x + t * 0.3, y - t * 0.24, x + t * 0.3, y + t * 0.1], fita)
}
const PAPEIS: [string, string][] = [[VERMELHO, OURO], [VERDE, '#f4f1ea'], ['#5d6fe0', OURO]]

/** Cabeça de rena de frente, no estilo de ícone. */
function rena(c: C, x: number, y: number, t: number, fase: number, solta: boolean) {
  const pulo = solta ? Math.abs(Math.sin(t * 5 + fase)) * 7 : Math.sin(t * 1.6 + fase) * 0.8
  c.save()
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + 19, 14, 4, 0, 0, 7); c.fill()
  c.translate(x, y - pulo); c.rotate(solta ? Math.sin(t * 5 + fase) * 0.12 : 0)
  c.lineCap = 'round'; c.lineJoin = 'round'
  for (const s of [-1, 1]) {
    linha(c, '#e2c79b', 2.6, s * 5, -9, s * 9, -18, s * 16, -23)
    linha(c, '#e2c79b', 2.2, s * 9, -18, s * 6, -25); linha(c, '#e2c79b', 2.2, s * 12, -20, s * 18, -17)
    poligono(c, [s * 8, -7, s * 19, -10, s * 12, -1], '#8a5733')
  }
  poligono(c, [-10, -8, 10, -8, 11, 2, 6, 15, -6, 15, -11, 2], '#a86d41')
  poligono(c, [-6, 5, 6, 5, 5, 15, -5, 15], '#d3a272')
  bola(c, -5, -1, 2.1, '#1b1210'); bola(c, 5, -1, 2.1, '#1b1210')
  bola(c, 0, 8, 3.8, fase === 0 ? '#ff3b4e' : '#33201a')
  if (fase === 0) brilho(c, 0, 8, 15, '#ff3b4e', 0.7)
  c.restore()
}

function pinheiro(c: C, x: number, y: number, r: number, giro: number) {
  for (const [k, cor] of [[1, '#12343a'], [0.72, '#1b4a4c'], [0.44, '#2c686a'], [0.18, '#dff1fb']] as const) {
    const p: number[] = []
    for (let i = 0; i < 16; i++) {
      const a = giro + (i / 16) * Math.PI * 2, q = r * k * (i % 2 ? 0.68 : 1)
      p.push(x + Math.cos(a) * q, y + Math.sin(a) * q)
    }
    poligono(c, p, cor)
  }
}

function piso(c: C, x: number, y: number, w: number, h: number, tipo: Piso) {
  const [a, b] = CHAO[tipo]
  c.save()
  c.beginPath(); c.rect(x, y, w, h); c.clip()
  c.fillStyle = a; c.fillRect(x, y, w, h)
  if (tipo === 'ladrilho' || tipo === 'xadrez') {
    const t = 40
    c.fillStyle = b
    for (let l = 0; l * t < h; l++) for (let k = l % 2; k * t < w; k += 2) c.fillRect(x + k * t, y + l * t, t, t)
  } else if (tipo === 'losango') {
    for (let k = -h; k < w; k += 40) { linha(c, b, 2, x + k, y, x + k + h, y + h); linha(c, b, 2, x + k + h, y, x + k, y + h) }
  } else {
    const t = tipo === 'tabua' ? 20 : 48
    for (let l = 0; l * t < h; l++) {
      linha(c, b, 1.5, x, y + l * t, x + w, y + l * t)
      for (let k = l % 2 ? 60 : 0; k < w; k += tipo === 'tabua' ? 120 : 96) linha(c, b, 1.5, x + k, y + l * t, x + k, y + (l + 1) * t)
    }
  }
  c.restore()
}

function tapete(c: C, x: number, y: number, w: number, h: number, cor: string) {
  caixa(c, x, y, w, h, cor, 2)
  c.strokeStyle = OURO; c.globalAlpha = 0.55; c.lineWidth = 1.5; c.strokeRect(x + 5, y + 5, w - 10, h - 10); c.globalAlpha = 1
}

/** Folhas e pétalas, usadas no Jardim e nos canteiros. */
function flor(c: C, x: number, y: number, r: number, cor: string) {
  for (const s of [-1, 1]) { c.fillStyle = '#2f9f6c'; c.beginPath(); c.ellipse(x + s * r, y + r * 0.8, r * 0.9, r * 0.4, s * 0.5, 0, 7); c.fill() }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - 1.57; bola(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, cor) }
  bola(c, x, y, r * 0.36, OURO)
}
const PETALAS = ['#ff7f93', '#f4f7fc', '#b48cff', '#ff9d5c']
function alface(c: C, x: number, y: number, r: number) {
  for (let i = 0; i < 6; i++) { const a = i * 1.05; bola(c, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, i % 2 ? '#3f9a50' : '#57b463') }
  bola(c, x, y, r * 0.5, '#a5dc8c')
}
function tomate(c: C, x: number, y: number, r: number) {
  bola(c, x, y, r, '#e0402f'); bola(c, x - r * 0.35, y - r * 0.35, r * 0.25, '#ff9a86')
  for (let i = 0; i < 3; i++) { const a = -1.57 + (i - 1) * 1.1; linha(c, '#3f9a50', 1.4, x, y - r * 0.4, x + Math.cos(a) * r * 0.7, y - r * 0.4 + Math.sin(a) * r * 0.6) }
}
/** Cenoura em pé: folhas em cima, ponta para baixo. */
function cenoura(c: C, x: number, y: number) {
  for (const s of [-1, 0, 1]) linha(c, s ? '#3f9a50' : '#5cc06a', 2, x, y + 1, x + s * 4, y - 7 + Math.abs(s) * 2)
  poligono(c, [x - 4, y, x + 4, y, x + 1, y + 16, x - 1, y + 16], '#f08a3c')
  linha(c, '#c9651f', 1, x - 3, y + 4, x, y + 4); linha(c, '#c9651f', 1, x, y + 8, x + 2, y + 8)
}
/** Ferramentas da bancada, em pé, com o meio em (x, y). */
function bancadaDeFerramentas(c: C, x0: number, y0: number) {
  const aco = '#dbe4f0', cabo = '#5b3324'
  c.save(); c.translate(x0, y0); c.scale(0.5, 0.5)
  const x = 0, y = 0
  c.lineCap = 'round'; c.lineJoin = 'round'
  caixa(c, x - 54, y - 8, 5, 26, cabo, 2); caixa(c, x - 61, y - 18, 19, 11, '#4f5b78', 2) // marreta
  poligono(c, [x - 35, y - 5, x - 25, y - 5, x - 27, y + 18, x - 32, y + 18], aco) // serra
  for (let i = 0; i < 5; i++) poligono(c, [x - 35 + i * 0.6, y - 4 + i * 4.4, x - 38 + i * 0.6, y - 2 + i * 4.4, x - 34.6 + i * 0.6, y + i * 4.4], aco)
  caixa(c, x - 36, y - 18, 12, 13, VERMELHO, 4); caixa(c, x - 32, y - 14, 4, 5, '#95603f', 2)
  caixa(c, x - 9, y - 6, 18, 14, '#8a96b0', 3); caixa(c, x - 6, y - 3, 12, 8, '#4f5b78', 2) // caixa de parafusos
  linha(c, '#3d83c4', 4, x + 24, y + 17, x + 25, y + 5, x + 29, y - 3); linha(c, '#3d83c4', 4, x + 36, y + 17, x + 35, y + 5, x + 31, y - 3) // alicate
  linha(c, aco, 4, x + 29, y - 3, x + 27, y - 10, x + 29, y - 16); linha(c, aco, 4, x + 31, y - 3, x + 33, y - 10, x + 31, y - 16); bola(c, x + 30, y - 3, 2.6, '#4f5b78')
  caixa(c, x + 51, y - 10, 4, 28, cabo, 2); caixa(c, x + 48, y - 18, 14, 8, aco, 2); poligono(c, [x + 48, y - 18, x + 48, y - 11, x + 41, y - 10], aco) // martelo
  c.restore()
}

function movel(c: C, m: Movel) {
  const { x, y, w, h } = m, cx = x + w / 2, cy = y + h / 2
  const madeira = '#7a4a34', clara = '#95603f'
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8; c.shadowOffsetY = 3
  const base = (cor: string, r = 3) => { caixa(c, x, y, w, h, cor, r); c.shadowColor = 'transparent' }
  switch (m.tipo) {
    case 'geladeira': base('#e8eef7', 4); caixa(c, x + 3, y + 3, w - 6, 18, '#c9d5e6', 2); caixa(c, x + 3, y + 24, w - 6, h - 27, '#c9d5e6', 2); caixa(c, x + w - 10, y + 7, 3, 10, '#7f8da8', 1); caixa(c, x + w - 10, y + 29, 3, 16, '#7f8da8', 1); for (let i = 0; i < 3; i++) linha(c, '#5fa8dc', 1.6, x + 15 + Math.cos(i * 1.05) * 5, y + 12 + Math.sin(i * 1.05) * 5, x + 15 - Math.cos(i * 1.05) * 5, y + 12 - Math.sin(i * 1.05) * 5); presente(c, x + 14, y + 41, 9, VERMELHO, OURO); break
    case 'biscoitos': base(madeira); caixa(c, x + 4, y + 4, w - 8, h - 8, '#c9d3e2', 2); for (let i = 0; i < 4; i++) { bola(c, x + 10 + i * 10, cy, 4, '#c98a4b'); bola(c, x + 10 + i * 10, cy, 1.3, i % 2 ? VERMELHO : VERDE) } break
    case 'pinheiro':
      pinheiro(c, cx, cy, 34, 0.2); c.shadowColor = 'transparent'
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 9 + i * 1.5; bola(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.6, [VERMELHO, OURO, '#f4f7fc'][i % 3]) }
      break
    case 'aparador': base(madeira); for (let i = 0; i < 3; i++) bola(c, x + w * (0.2 + i * 0.3), cy, 5, [VERMELHO, OURO, '#f4f7fc'][i]); break
    case 'poltrona': base('#7c2433', 7); caixa(c, x + 5, y + 8, w - 10, h - 11, '#a83246', 4); break
    case 'globo': bola(c, cx, cy, 14, madeira); c.shadowColor = 'transparent'; bola(c, cx, cy, 11, '#3d83c4'); bola(c, cx - 4, cy - 3, 4, '#4fae78'); bola(c, cx + 4, cy + 4, 3, '#4fae78'); break
    case 'cartas': base(madeira); for (const [dx, dy] of [[7, 6], [24, 12], [40, 5]]) { caixa(c, x + dx, y + dy, 18, 13, '#f4f1ea', 1); linha(c, VERMELHO, 1.2, x + dx, y + dy, x + dx + 9, y + dy + 7, x + dx + 18, y + dy) } break
    case 'bau': base('#8a573f'); caixa(c, x, cy - 2, w, 4, OURO, 0); caixa(c, cx - 4, cy - 5, 8, 10, OURO, 1); break
    case 'criado': base(madeira); bola(c, cx, cy, 7, '#ffe9b0'); bola(c, cx, cy, 3, OURO); break
    case 'brinquedos':
      base('#3b2430')
      caixa(c, x + 5, y + 5, 12, 8, VERMELHO, 1); caixa(c, x + 18, y + 7, 9, 6, VERDE, 1); bola(c, x + 38, cy, 5.5, '#5d6fe0'); presente(c, x + 54, cy, 11, VERDE, OURO)
      bola(c, x + 70, cy, 5, '#a86d41'); bola(c, x + 66, cy - 4, 2, '#a86d41'); bola(c, x + 74, cy - 4, 2, '#a86d41'); bola(c, x + 84, cy, 4.5, OURO)
      break
    case 'mesinha': base(clara, 4); for (const dx of [11, 25]) { bola(c, x + dx, cy, 5.5, '#f4f7fc'); bola(c, x + dx, cy, 3.6, '#5b3324') } break
    case 'banco': base(clara, 2); for (let i = 1; i < 4; i++) linha(c, madeira, 1.5, x, y + i * 12, x + w, y + i * 12); break
    case 'canteiro': base('#6b4130'); caixa(c, x + 3, y + 3, w - 6, h - 6, '#3b2430', 2); for (let i = 0; i < 5; i++) flor(c, x + 7 + i * 9.5, cy - (i % 2) * 2, 5.5, PETALAS[i % 4]); break
    case 'mesaEstabulo':
      base(clara)
      for (let i = 0; i < 3; i++) cenoura(c, x + 9 + i * 10, y + 10)
      bola(c, x + 46, cy, 10, '#7f8da8'); bola(c, x + 46, cy, 7.5, '#3b4560') // balde de maçãs
      for (const [dx, dy] of [[-3, -2], [3, -1], [0, 3]]) bola(c, x + 46 + dx, cy + dy, 3, VERMELHO)
      break
    case 'bebedouro': base(madeira); caixa(c, x + 4, y + 4, w - 8, h - 8, '#2f86b8', 2); for (const dy of [14, 28, 40]) linha(c, '#8fd0ee', 1.5, x + 7, y + dy, x + w - 9, y + dy - 3); break
    case 'barris': for (const [dx, dy] of [[12, 13], [37, 15], [24, 37]]) { bola(c, x + dx, y + dy, 12, madeira); bola(c, x + dx, y + dy, 9, clara); bola(c, x + dx, y + dy, 2, '#3b2430') } break
    case 'violao': bola(c, cx - 3, cy + 8, 10, '#c98a4b'); bola(c, cx + 1, cy - 2, 7, '#c98a4b'); c.shadowColor = 'transparent'; bola(c, cx - 1, cy + 2, 3, '#3b2430'); linha(c, '#5b3324', 3.5, cx + 2, cy - 5, cx + 10, cy - 18); break
    case 'embrulho': base(clara); caixa(c, x + 5, y + 5, 26, 5, VERMELHO, 2); caixa(c, x + 5, y + 13, 26, 5, VERDE, 2); presente(c, x + 50, cy, 16, '#5d6fe0', OURO); break
    case 'bancada':
      caixa(c, x, y, w, h, '#c9d3e2'); c.shadowColor = 'transparent'
      caixa(c, x + 60, y + 4, 60, 18, '#1b2233')
      for (let i = 0; i < 3; i++) { c.strokeStyle = i === 1 ? '#ff8a4c' : '#5f6d8c'; c.lineWidth = 2; c.beginPath(); c.arc(x + 72 + i * 18, y + 13, 5.5, 0, 7); c.stroke() }
      caixa(c, x + 145, y + 5, 46, 16, '#8b9ab3'); caixa(c, x + 148, y + 8, 40, 10, '#6c7a97', 2); caixa(c, x + 166, y + 2, 4, 10, '#eef2f8', 1) // pia
      caixa(c, x + 16, y + 5, 30, 16, clara, 2); caixa(c, x + 21, y + 11, 20, 3, '#eef2f8', 1) // tábua e faca
      break
    case 'mesa': caixa(c, x, y, w, h, madeira, 5); c.shadowColor = 'transparent'; caixa(c, x + 5, y + 5, w - 10, h - 10, clara)
      alface(c, x + 20, y + 19, 10); tomate(c, x + 15, y + 41, 5.5); tomate(c, x + 28, y + 43, 5)
      alface(c, x + 112, y + 40, 10); tomate(c, x + 106, y + 16, 5.5); tomate(c, x + 118, y + 19, 5)
      break
    case 'jantar':
      for (let i = 0; i < 5; i++) for (const s of [y - 14, y + h + 2]) caixa(c, x + 16 + i * 35, s, 18, 12, VERMELHO)
      caixa(c, x, y, w, h, madeira, 5); c.shadowColor = 'transparent'
      caixa(c, x + 8, cy - 9, w - 16, 18, VERDE)
      for (let i = 0; i < 5; i++) for (const s of [y + 13, y + h - 13]) { bola(c, x + 25 + i * 35, s, 7.5, '#eef2f8'); bola(c, x + 25 + i * 35, s, 4.5, '#cfd8e6') }
      for (const s of [-40, 0, 40]) bola(c, cx + s, cy, 4, OURO)
      break
    case 'estante':
      caixa(c, x, y, w, h, '#3b2430')
      c.shadowColor = 'transparent'
      if (h > w) { for (let i = 0; i * 8 < h - 8; i++) { c.fillStyle = [VERMELHO, VERDE, '#5d6fe0', OURO, '#b9c5da'][(i * 7) % 5]; c.fillRect(x + 3, y + 4 + i * 8, w - 6, 6) } break }
      for (let i = 0; i * 8 < w - 8; i++) { c.fillStyle = [VERMELHO, VERDE, '#5d6fe0', OURO, '#b9c5da'][(i * 7) % 5]; c.fillRect(x + 4 + i * 8, y + 3, 6, h - 6) }
      break
    case 'escrivaninha': caixa(c, x, y, w, h, madeira); c.shadowColor = 'transparent'; caixa(c, x + 8, y + 9, 15, 21, '#f4f1ea', 1); caixa(c, x + 24, y + 9, 15, 21, '#e6dfd0', 1); for (let i = 0; i < 4; i++) { linha(c, '#a99f8c', 1, x + 11, y + 14 + i * 4, x + 20, y + 14 + i * 4); linha(c, '#a99f8c', 1, x + 27, y + 14 + i * 4, x + 36, y + 14 + i * 4) } bola(c, x + 55, y + 14, 5, OURO); break
    case 'cama':
      caixa(c, x, y, w, h, madeira, 4); c.shadowColor = 'transparent'
      caixa(c, x + 8, y + 7, 34, 22, '#f4f7fc', 4); caixa(c, x + w - 42, y + 7, 34, 22, '#f4f7fc', 4)
      caixa(c, x + 4, y + 40, w - 8, h - 44, VERMELHO); caixa(c, x + 4, y + 34, w - 8, 13, '#f4f7fc')
      break
    case 'oficina':
      caixa(c, x, y, w, h, clara, 4); c.shadowColor = 'transparent'
      bancadaDeFerramentas(c, cx, cy)
      break
    case 'sofa': caixa(c, x, y, w, h, '#2d4b8f', 5); c.shadowColor = 'transparent'; caixa(c, x + 6, y + 5, w / 2 - 8, h - 10, '#3d60b0'); caixa(c, cx + 2, y + 5, w / 2 - 8, h - 10, '#3d60b0'); caixa(c, x + 9, y + 7, 12, 12, VERMELHO, 3); caixa(c, x + w - 21, y + 7, 12, 12, OURO, 3); break
    case 'fonte': caixa(c, x, y, w, h, '#c4d2df', 8); c.shadowColor = 'transparent'; caixa(c, x + 6, y + 6, w - 12, h - 12, '#2f86b8', 6); caixa(c, cx - 7, cy - 7, 14, 14, '#dff1fb'); break
    case 'baia': caixa(c, x, y, w, h, madeira, 1); for (const dy of [0, h - 10]) caixa(c, x - 2, y + dy, w + 4, 10, clara, 2); break
    case 'feno': caixa(c, x, y, w, h, '#d3a94f'); c.shadowColor = 'transparent'; linha(c, '#8c6a2b', 2, x + 22, y, x + 22, y + h); linha(c, '#8c6a2b', 2, x + 44, y, x + 44, y + h); for (let i = 0; i < 12; i++) linha(c, i % 2 ? '#f2d083' : '#b98c38', 1.3, x + 3 + i * 5, y + 5 + (i * 7) % (h - 12), x + 8 + i * 5, y + 8 + (i * 7) % (h - 12)); break
    case 'prisao':
      caixa(c, x, y, w, h, '#1b2233', 2); c.shadowColor = 'transparent'
      for (let i = 1; i < 4; i++) linha(c, '#2a3350', 1.5, x, y + i * 18, x + w, y + i * 18)
      caixa(c, x + w / 2 - 34, y + h - 15, 68, 10, madeira, 2)
      break
    case 'caldeira': caixa(c, x, y, w, h, '#6c7a97', 5); c.shadowColor = 'transparent'; caixa(c, x + 8, y + 8, w - 16, 14, '#1b2233'); caixa(c, x + 14, y + 34, w - 28, 26, '#ff8a4c'); for (let i = 0; i < 3; i++) caixa(c, x + 20 + i * 9, y + 34, 3, 26, '#1b2233', 0); break
    case 'piano': caixa(c, x, y, w, h, '#151824', 5); c.shadowColor = 'transparent'; caixa(c, x + 5, y + 5, w - 10, 13, '#f4f7fc', 1); for (let i = 1; i < 12; i++) caixa(c, x + 5 + i * 7, y + 5, 3, 8, '#151824', 0); break
    case 'pilha': c.shadowColor = 'transparent'; presente(c, x + 14, y + 21, 26, VERDE, OURO); presente(c, x + 43, y + 18, 30, VERMELHO, '#f4f1ea'); break
    case 'armario': caixa(c, x, y, w, h, '#6b4130'); c.shadowColor = 'transparent'; caixa(c, x + 3, y + 3, w / 2 - 4, h - 6, '#8a573f', 1); caixa(c, cx + 1, y + 3, w / 2 - 4, h - 6, '#8a573f', 1); bola(c, cx - 4, cy, 1.6, OURO); bola(c, cx + 4, cy, 1.6, OURO); break
    case 'painel': case 'aquecedor': case 'arvore': case 'saco': break // desenhados a cada quadro
  }
  c.restore()
}

/** Cenário parado: neve, casa, pisos, móveis e paredes. */
export function pintarCenario(escala: number) {
  const tela = document.createElement('canvas')
  tela.width = LARGURA * escala; tela.height = ALTURA * escala
  const c = tela.getContext('2d')!
  c.scale(escala, escala)
  c.fillStyle = NEVE; c.fillRect(0, 0, LARGURA, ALTURA)
  for (let i = 0; i < 26; i++) { const x = i * 64 + (i % 2) * 12; pinheiro(c, x, 18 + (i % 3) * 7, 31, i); pinheiro(c, x + 20, ALTURA - 8 - (i % 3) * 6, 29, i + 0.5) }
  for (let i = 0; i < 12; i++) for (const s of [0, 1]) pinheiro(c, s ? LARGURA - 28 - (i % 2) * 44 : 28 + (i % 2) * 44, 80 + i * 66, 34, i + s)

  c.save(); c.shadowColor = 'rgba(4,8,22,.7)'; c.shadowBlur = 40; c.shadowOffsetY = 10
  c.fillStyle = '#2a2336'; c.fillRect(CASA.x, CASA.y, CASA.w, CASA.h); c.restore()
  for (const y of [313, 573]) tapete(c, 154, y, 1292, 44, '#8f1d31')
  for (const x of [153, 533, 1023, 1403]) tapete(c, x, 372, 44, 186, '#7c1a2c')

  for (const s of SALAS) {
    piso(c, s.x, s.y, s.w, s.h, s.piso)
    c.save(); c.globalAlpha = 0.07; c.fillStyle = COR_ALA[s.ala]; c.fillRect(s.x, s.y, s.w, s.h); c.restore()
  }
  tapete(c, 522, 136, 236, 122, '#1c5240'); tapete(c, 924, 118, 104, 30, '#7c1a2c')
  tapete(c, 1240, 170, 110, 72, '#1c5240'); tapete(c, 730, 404, 140, 130, '#8f1d31')
  tapete(c, 770, 638, 60, 184, '#8f1d31'); tapete(c, 980, 682, 132, 100, '#2a4480'); tapete(c, 1262, 672, 120, 100, '#1c5240')
  for (const [x, y] of [[1100, 392], [1372, 440], [1100, 540], [1372, 490], [476, 90], [804, 90], [718, 814]]) { c.save(); c.translate(x, y); c.scale(0.4, 0.4); pinheiro(c, 0, 0, 30, 0); c.restore() }
  presente(c, 745, 520, 18, VERDE, OURO); presente(c, 856, 518, 20, '#5d6fe0', OURO); presente(c, 852, 420, 15, '#f4f1ea', VERMELHO)
  // Palha solta nas baias das renas.
  for (let i = 0; i < 46; i++) { const x = (i % 2 ? 364 : 152) + acaso(i + 1) * 78, y = 756 + acaso(i + 60) * 64, a = acaso(i + 130) * 3; linha(c, i % 3 ? '#d3a94f' : '#8c6a2b', 1.6, x, y, x + Math.cos(a) * 9, y + Math.sin(a) * 5) }
  for (const m of MOVEIS) movel(c, m)


  // Paredes retas: corpo escuro e um fio de luz no meio.
  c.lineCap = 'square'
  c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 10; c.shadowOffsetY = 4
  for (const p of PAREDES) linha(c, '#141b30', 10, ...p)
  c.restore()
  for (const p of PAREDES) linha(c, '#141b30', 10, ...p)
  for (const p of PAREDES) linha(c, '#e9f1ff', 1.8, ...p)
  // Porta da frente, trancada.
  caixa(c, 755, 824, 90, 12, '#8f1d31', 1); caixa(c, 798, 824, 4, 12, OURO, 0)
  return tela
}

/** Fumaça em ciclo: cada bolha sobe, cresce e some. */
function fumaca(c: C, x: number, y: number, t: number, n = 9, cor = '70,70,80') {
  for (let i = 0; i < n; i++) {
    const p = (t * 0.28 + i / n) % 1
    bola(c, x + Math.sin(p * 7 + i * 2.1) * (4 + p * 12), y - p * 74, 4 + p * 13, `rgba(${cor},${(1 - p) * 0.5 * Math.min(1, p * 8)})`)
  }
}

function peru(c: C, t: number, queimado: boolean) {
  const x = 0, y = 0
  c.save(); c.translate(OBJETIVOS.ceia.x, OBJETIVOS.ceia.y); c.scale(0.68, 0.68)
  const corpo = queimado ? '#1d1716' : '#c9762f', claro = queimado ? '#362a27' : '#eda654'
  c.fillStyle = '#eef2f8'; c.beginPath(); c.ellipse(x, y, 42, 24, 0, 0, 7); c.fill()
  c.fillStyle = '#d5dce8'; c.beginPath(); c.ellipse(x, y, 36, 19, 0, 0, 7); c.fill()
  // talheres ao lado do prato: garfo à esquerda, faca à direita
  c.lineCap = 'round'
  linha(c, '#c9d2e0', 2.4, x - 50, y + 16, x - 50, y - 6); for (const d of [-2.5, 0, 2.5]) linha(c, '#c9d2e0', 1.1, x - 50 + d, y - 6, x - 50 + d, y - 15)
  linha(c, '#c9d2e0', 2.4, x + 50, y + 16, x + 50, y + 2); poligono(c, [x + 48.6, y + 2, x + 52.6, y + 2, x + 51, y - 16, x + 48.6, y - 14], '#c9d2e0')
  // folhas de alface por baixo da ave
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; c.fillStyle = queimado ? '#3c3638' : i % 2 ? '#4f9e4f' : '#6dbb5c'; c.beginPath(); c.ellipse(x + Math.cos(a) * 25, y + Math.sin(a) * 12, 9, 5, a, 0, 7); c.fill() }
  // rodelas de tomate e azeitonas na borda
  for (const [a, b] of [[-28, -6], [27, -8], [-6, 14]]) { bola(c, x + a, y + b, 4.2, queimado ? '#4a2a26' : '#d9372a'); if (!queimado) bola(c, x + a, y + b, 2.4, '#f07a5e') }
  for (const [a, b] of [[-30, 5], [30, 4], [8, 15], [-16, -13], [15, -14]]) { bola(c, x + a, y + b, 2.2, '#22251c'); bola(c, x + a - 0.6, y + b - 0.6, 0.7, '#6a6f5c') }
  for (const s of [-1, 1]) {
    linha(c, queimado ? '#57504c' : '#f4e6cf', 5, x + s * 22, y + 8, x + s * 34, y + 13)
    c.fillStyle = corpo; c.beginPath(); c.ellipse(x + s * 17, y + 5, 11, 7.5, s * 0.5, 0, 7); c.fill()
  }
  c.fillStyle = corpo; c.beginPath(); c.ellipse(x, y - 1, 20, 14.5, 0, 0, 7); c.fill()
  c.fillStyle = claro; c.beginPath(); c.ellipse(x - 5, y - 6, 10, 4.5, -0.3, 0, 7); c.fill()
  if (queimado) {
    for (let i = 0; i < 5; i++) bola(c, x - 14 + i * 7, y + Math.sin(i * 3) * 6, 1.7, `rgba(255,${90 + i * 20},40,${0.5 + Math.sin(t * 6 + i * 2) * 0.5})`)
    fumaca(c, x, y - 8, t)
  } else fumaca(c, x, y - 10, t * 0.7, 3, '255,255,255')
  c.restore()
}

function aquecedor(c: C, t: number, desligado: boolean) {
  const { x, y } = OBJETIVOS.aquecedor
  caixa(c, x - 45, y - 12, 90, 24, desligado ? '#51698c' : '#2b2130', 5)
  for (let i = 0; i < 9; i++) caixa(c, x - 38 + i * 9, y - 8, 5, 16, desligado ? '#a9d6f2' : `rgb(255,${130 + Math.sin(t * 3 + i) * 30},60)`, 2)
  if (!desligado) { brilho(c, x, y + 10, 90, '#ff7a2e', 0.5 + Math.sin(t * 2.2) * 0.06); return }
  for (let i = 0; i < 6; i++) poligono(c, [x - 40 + i * 15, y + 11, x - 33 + i * 15, y + 11, x - 36.5 + i * 15, y + 18 + (i % 3) * 4], '#dff4ff')
}

function arvore(c: C, t: number, semEstrela: boolean) {
  const { x, y } = OBJETIVOS.estrela
  for (const [r, cor] of [[46, '#0f4a38'], [36, '#17664a'], [25, '#218259'], [13, '#2f9f6c']] as const) {
    const p: number[] = []
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + r, q = i % 2 ? r * 0.74 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q) }
    poligono(c, p, semEstrela ? '#' + cor.slice(1).replace(/../g, (h) => Math.round(parseInt(h, 16) * 0.6).toString(16).padStart(2, '0')) : cor)
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, r = 12 + (i / 22) * 29
    const cor = ['#ff4d5e', OURO, '#7cc8ff', '#f4f7fc'][i % 4], aceso = semEstrela ? 0.22 : 0.55 + Math.sin(t * 3 + i * 1.7) * 0.45
    c.globalAlpha = aceso; bola(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 2.6, cor); c.globalAlpha = 1
  }
  if (semEstrela) return
  brilho(c, x, y, 70, OURO, 0.4 + Math.sin(t * 2) * 0.1)
  const p: number[] = []
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, q = i % 2 ? 5 : 12; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q) }
  poligono(c, p, '#ffe08a')
}

function saco(c: C, rasgado: boolean) {
  const { x, y } = OBJETIVOS.presentes
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8; c.shadowOffsetY = 3
  if (rasgado) poligono(c, [x - 29, y - 8, x - 14, y - 16, x + 16, y - 14, x + 30, y - 4, x + 26, y + 18, x - 24, y + 20], '#8d1b2e')
  else poligono(c, [x - 24, y - 26, x + 24, y - 26, x + 31, y + 8, x + 22, y + 27, x - 22, y + 27, x - 31, y + 8], VERMELHO)
  c.restore()
  if (rasgado) { // o rasgo em zigue-zague e os fiapos
    poligono(c, [x - 22, y - 3, x - 12, y - 7, x - 4, y - 1, x + 5, y - 7, x + 13, y, x + 23, y - 3, x + 14, y + 8, x + 5, y + 3, x - 4, y + 11, x - 13, y + 4], '#2a0c14')
    for (const [a, b] of [[-12, -7], [5, -7], [-4, 11], [14, 8]]) linha(c, '#f4f7fc', 1.5, x + a, y + b, x + a * 1.25, y + b * 1.6)
    return
  }
  c.fillStyle = '#f4f7fc'; c.beginPath(); c.ellipse(x, y - 6, 23, 15, 0, 0, 7); c.fill()
  c.fillStyle = '#2a0c14'; c.beginPath(); c.ellipse(x, y - 6, 18, 11, 0, 0, 7); c.fill()
  const onde: [number, number][] = [[-8, -9], [9, -9], [0, -1]]
  for (let i = 0; i < 3; i++) presente(c, x + onde[i][0], y + onde[i][1], 14, ...PAPEIS[i])
}

/** Ícone do que se pega para consertar, com uma luz para chamar atenção. */
function ferramenta(c: C, f: Ferramenta, t: number) {
  const { x, y } = FERRAMENTAS[f]
  brilho(c, x, y, 40, OURO, 0.65 + Math.sin(t * 4) * 0.2)
  c.save(); c.translate(x, y - 3 + Math.sin(t * 3) * 2); c.lineCap = 'round'; c.lineJoin = 'round'
  if (f === 'ingredientes') { bola(c, -6, 2, 5, '#f08a3c'); bola(c, 5, 3, 5, VERMELHO); poligono(c, [-3, -10, 4, -10, 2, 1, -1, 1], '#4fae78') }
  else if (f === 'chave') { c.rotate(0.7); caixa(c, -4, -14, 8, 13, VERMELHO, 3); caixa(c, -1.5, -1, 3, 12, '#e8eef7', 0); caixa(c, -3, 9, 6, 4, '#e8eef7', 1) }
  else if (f === 'estrela') {
    const p: number[] = []
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, q = i % 2 ? 5 : 12; p.push(Math.cos(a) * q, Math.sin(a) * q) }
    poligono(c, p, '#ffe08a')
  } else if (f === 'feno') for (let i = -3; i <= 3; i++) linha(c, i % 2 ? '#f2d083' : '#c99a3d', 3, i * 1.5, 8, i * 4, -9)
  else if (f === 'agulha') { c.rotate(0.8); linha(c, '#f4f7fc', 2.6, 0, -12, 0, 12); linha(c, VERMELHO, 1.6, 0, -11, 7, -6, 4, 2, 10, 7) }
  else { poligono(c, [0, 0, -13, -8, -13, 8], VERMELHO); poligono(c, [0, 0, 13, -8, 13, 8], VERMELHO); bola(c, 0, 0, 4, '#ff7f93') }
  c.restore()
}

function armadilha(c: C, p: Ponto, fechada = false) {
  c.save(); c.translate(p.x, p.y)
  c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(0, 3, 16, 8, 0, 0, 7); c.fill()
  const h = fechada ? 4 : 10
  for (const s of [-1, 1]) {
    c.strokeStyle = '#b9c5da'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 14, h, 0, s < 0 ? Math.PI : 0, s < 0 ? Math.PI * 2 : Math.PI); c.stroke()
    for (let i = -2; i <= 2; i++) poligono(c, [i * 5 - 2, s * (h - 1 - Math.abs(i)), i * 5 + 2, s * (h - 1 - Math.abs(i)), i * 5, s * (h - 6 - Math.abs(i))], '#e8eef7')
  }
  bola(c, 0, 0, 3, VERMELHO); c.restore()
}

/** Grade da cela, por cima de quem está preso. */
function grade(c: C) {
  const { x, y, w, h } = PRISAO
  for (let i = 0; i <= 7; i++) linha(c, '#8b9ab3', i % 7 ? 2.4 : 4, x + (w / 7) * i, y, x + (w / 7) * i, y + h)
  linha(c, '#8b9ab3', 4, x, y, x + w, y); linha(c, '#8b9ab3', 4, x, y + h, x + w, y + h)
  caixa(c, x + w / 2 - 6, y + h / 2 - 7, 12, 13, OURO, 2); bola(c, x + w / 2, y + h / 2 - 1, 2, '#1b2233')
}

/** Escuridão da abertura (0 a 1) no instante da partida: a casa surge, as luzes piscam e tudo apaga. */
const LUZES: [number, number][] = [[0, 1], [2400, 0.18], [3300, 0.18], [3380, 0.7], [3600, 0.2], [4200, 0.2], [4280, 0.8], [4550, 0.28], [5100, 0.28], [5180, 0.88], [5500, 0.4], [5700, 0.4], [5900, 1], [TEMPOS.abertura, 1], [TEMPOS.abertura + 900, 0]]
function escuridao(agora: number) {
  const ms = agora + TEMPOS.abertura, i = LUZES.findIndex(([em]) => em > ms)
  if (i < 1) return i < 0 ? 0 : 1
  const [a, de] = LUZES[i - 1], [b, para] = LUZES[i]
  return de + ((para - de) * (ms - a)) / (b - a)
}
function abertura(c: C, larg: number, alt: number, forca: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  const g = c.createRadialGradient(larg / 2, alt / 2, Math.min(larg, alt) * 0.2, larg / 2, alt / 2, Math.hypot(larg, alt) / 2)
  g.addColorStop(0, `rgba(3,4,12,${forca})`); g.addColorStop(1, `rgba(3,4,12,${Math.min(1, forca * 3.6)})`)
  c.fillStyle = g; c.fillRect(0, 0, larg, alt)
}

function painelLuz(c: C, t: number, semLuz: number) {
  const { x, y } = DISJUNTOR
  caixa(c, x - 27, y - 7, 54, 14, '#0d1322', 2)
  for (let i = 0; i < 5; i++) caixa(c, x - 22 + i * 10, y - 4, 6, 8, i >= 5 - semLuz ? (Math.sin(t * 9) > 0 ? '#ff3b4e' : '#4a1420') : '#4be08f', 1)
}

function alcapao(c: C, p: Ponto) {
  caixa(c, p.x - 14, p.y - 14, 28, 28, '#3b2430', 2); caixa(c, p.x - 11, p.y - 11, 22, 22, '#6b4130', 1)
  linha(c, '#3b2430', 2, p.x, p.y - 11, p.x, p.y + 11); bola(c, p.x + 5, p.y, 2, OURO)
}

const fotos = new Map<string, HTMLImageElement>()
function foto(url: string) {
  let i = fotos.get(url)
  if (!i) { i = new Image(); i.src = url; fotos.set(url, i) }
  return i.complete && i.naturalWidth ? i : null
}

const R = 18
function token(c: C, p: Partida, k: Token, t: number, controlado: boolean) {
  const { x, y } = k, preso = k.fora?.tipo === 'preso', pego = k.fora?.tipo === 'armadilha', caido = !!k.fora && !preso && !pego
  const treme = p.frio() && k.papel === 'ajudante' && !k.fora ? Math.sin(t * 46 + x) * 0.9 : 0
  c.save(); c.translate(x + treme, y + (k.rota.length || k.dir ? -Math.abs(Math.sin(t * 9)) * 2.5 : 0))
  if (controlado) { // só uma luz no chão, sem contorno
    brilho(c, 0, 4, 40, k.papel === 'grinch' ? '#57e08a' : '#ffd98a', 0.75)
  }
  c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(0, 15, 16, 6, 0, 0, 7); c.fill()
  if (caido) c.rotate(Math.PI / 2)
  c.save()
  c.beginPath(); c.arc(0, 0, R, 0, 7); c.clip()
  c.fillStyle = k.papel === 'grinch' ? '#1f5a3a' : '#7c2433'; c.fillRect(-R, -R, R * 2, R * 2)
  const img = k.foto ? foto(k.foto) : null
  if (img) {
    // Retratos em pé: aproveita a parte de cima, onde fica o rosto.
    const l = Math.min(img.naturalWidth, img.naturalHeight)
    c.drawImage(img, (img.naturalWidth - l) / 2, (img.naturalHeight - l) * 0.12, l, l, -R, -R, R * 2, R * 2)
  } else {
    c.fillStyle = '#fff'; c.font = '700 15px Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(k.nome.slice(0, 2).toUpperCase(), 0, 2)
  }
  if (k.fora) { c.fillStyle = 'rgba(20,24,48,.45)'; c.fillRect(-R, -R, R * 2, R * 2) }
  if (p.frio() && k.papel === 'ajudante') { c.fillStyle = 'rgba(120,200,255,.28)'; c.fillRect(-R, -R, R * 2, R * 2) }
  c.restore()
  // Gorro: vermelho para ajudante, verde para Grinch.
  c.save(); c.rotate(-0.22)
  poligono(c, [-13, -13, 13, -13, 9, -22, 17, -29, 1, -30, -8, -23], k.papel === 'grinch' ? '#2fb35f' : VERMELHO)
  caixa(c, -15, -16, 30, 7, '#f6f8fc', 3.5); bola(c, 17, -28, 4.2, '#f6f8fc')
  c.restore()
  if (preso) { // embrulhado para presente
    c.fillStyle = VERMELHO; c.fillRect(-R, -3, R * 2, 6); c.fillRect(-3, -8, 6, R + 8)
    poligono(c, [0, 0, -11, -7, -11, 6], OURO); poligono(c, [0, 0, 11, -7, 11, 6], OURO)
  }
  c.restore()
  if (caido) {
    c.fillStyle = '#fff'; c.textAlign = 'center'
    for (let i = 0; i < 3; i++) { const q = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - q; c.font = `700 ${8 + q * 9}px Montserrat, sans-serif`; c.fillText('Z', x + 12 + q * 14, y - 14 - q * 26) }
    c.globalAlpha = 1
  }
  if (p.frio() && k.papel === 'ajudante' && !k.fora) { // bafo
    const q = (t * 0.6 + x * 0.01) % 1
    bola(c, x + 8 + q * 14, y + 4 - q * 5, 2 + q * 6, `rgba(230,246,255,${(1 - q) * 0.5})`)
  }
  if (k.canal) {
    const f = Math.min(1, (p.agora - k.canal.inicio) / k.canal.duracao)
    caixa(c, x - 22, y + 24, 44, 6, 'rgba(8,10,22,.85)', 3); caixa(c, x - 21, y + 25, 42 * f, 4, k.papel === 'grinch' ? '#57e08a' : OURO, 2)
  }
  if (pego) armadilha(c, { x, y: y + 14 }, true)
  etiqueta(c, k, y + (k.canal ? 33 : 23))
}

function etiqueta(c: C, k: Token, y: number) {
  c.font = '600 9.5px Montserrat, sans-serif'; c.textAlign = 'center'
  c.fillStyle = 'rgba(8,10,22,.7)'; const l = c.measureText(k.nome).width + 10
  c.beginPath(); c.roundRect(k.x - l / 2, y, l, 14, 4); c.fill()
  c.fillStyle = k.papel === 'grinch' ? '#8ff0b4' : '#fff'; c.fillText(k.nome, k.x, y + 10.5)
}

export interface Camera { x: number; y: number; zoom: number }
export interface Cena { cenario: HTMLCanvasElement; nevoa: HTMLCanvasElement; partida: Partida; quem: Token | null; camera: Camera }

/** Um quadro. `quem` nulo = mestre vendo tudo. */
export function desenharQuadro(c: C, larg: number, alt: number, dpr: number, cena: Cena, t: number) {
  const { partida: p, quem, camera } = cena
  const z = camera.zoom * dpr, ox = larg / 2 - camera.x * z, oy = alt / 2 - camera.y * z
  const ve = (o: Ponto) => !quem || p.ve(quem, o)
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = NEVE; c.fillRect(0, 0, larg, alt)
  c.setTransform(z, 0, 0, z, ox, oy)
  c.drawImage(cena.cenario, 0, 0, LARGURA, ALTURA)

  // Antes do alerta, o ajudante só nota o estrago se estiver vendo.
  const nota = (o: Objetivo) => p.estragos[o] !== undefined && (p.sabido(o, quem?.papel ?? 'grinch') || ve(OBJETIVOS[o]))
  peru(c, t, nota('ceia'))
  aquecedor(c, t, nota('aquecedor'))
  arvore(c, t, nota('estrela'))
  const fugiram = p.soltos.renas, estreia = p.agora < 0
  BAIAS.forEach((b, i) => { if (!fugiram || fugiram[i].ok || !nota('renas')) rena(c, b.x, b.y, t, i, false) })
  const rasgado = nota('presentes')
  saco(c, rasgado)
  if (rasgado) PRESENTES_CAIDOS.forEach((q, i) => presente(c, q.x, q.y, 20, ...PAPEIS[i % 3]))
  for (const f of LISTA_FERRAMENTAS) if (p.estragos[FERRAMENTAS[f].para] !== undefined && (!quem || (quem.papel === 'ajudante' && !quem.itens.includes(f) && p.precisa(quem, f)))) ferramenta(c, f, t)
  TOCAS.forEach((a, i) => {
    if (!p.balanca(i) || !ve(a)) return
    c.save(); c.translate(Math.sin(t * 34) * 1.6, Math.cos(t * 27) * 0.8); movel(c, MOVEL_DA_TOCA[i]); c.restore()
  })
  painelLuz(c, t, p.apagao.length)
  if (!estreia && (!quem || quem.papel === 'grinch')) PASSAGENS.flat().forEach((a) => alcapao(c, a))
  fugiram?.forEach((e, i) => { if (!e.ok && ve(e)) rena(c, e.x, e.y, t, i, true) })
  // O ajudante só nota a armadilha de perto, e meio apagada.
  for (const a of p.armadilhas) {
    if (quem?.papel === 'ajudante' && (distancia(quem, a) > 75 || !ve(a))) continue
    c.globalAlpha = quem?.papel === 'ajudante' ? 0.45 : 1; armadilha(c, a); c.globalAlpha = 1
  }

  // Luz de Natal correndo pelo contorno da casa.
  const volta = 2 * (CASA.w + CASA.h)
  for (let i = 0; i < 104; i++) {
    let d = (i / 104) * volta, x = CASA.x, y = CASA.y
    if (d < CASA.w) x += d
    else if ((d -= CASA.w) < CASA.h) { x += CASA.w; y += d } else if ((d -= CASA.h) < CASA.w) { x += CASA.w - d; y += CASA.h } else y += CASA.h - (d - CASA.w)
    c.globalAlpha = p.tudoApagado() ? 0.12 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.4 + i * 2.1))
    bola(c, x, y, 3, ['#ff4d5e', '#4be08f', OURO, '#7cc8ff'][i % 4])
  }
  c.globalAlpha = 1

  if (p.frio()) { c.fillStyle = 'rgba(96,170,240,.17)'; c.fillRect(CASA.x, CASA.y, CASA.w, CASA.h) }
  if (p.apagao.length) {
    c.fillStyle = quem?.papel === 'ajudante' ? 'rgba(2,3,9,.97)' : 'rgba(3,4,12,.55)'
    for (const s of p.tudoApagado() ? [CASA] : SALAS.filter((q) => p.apagao.includes(q.ala))) {
      c.save(); c.beginPath(); c.rect(s.x, s.y, s.w, s.h); c.clip()
      c.beginPath(); c.rect(s.x, s.y, s.w, s.h)
      if (quem?.papel === 'ajudante' && p.semLuz(quem)) {
        c.moveTo(quem.x + ALCANCE.escuro, quem.y); c.arc(quem.x, quem.y, ALCANCE.escuro, 0, Math.PI * 2)
      }
      c.fill('evenodd'); c.restore()
    }
  }

  // Escondido some do mapa; só o próprio lado sabe qual armário.
  if (!estreia) for (const k of p.tokens) {
    if (k.toca !== null) {
      if (quem && quem.papel !== k.papel) continue
      const a = TOCAS[k.toca]
      c.globalAlpha = 0.75; token(c, p, { ...k, x: a.x, y: a.y + 6 }, t, k === quem); c.globalAlpha = 1
    } else if (p.disfarcado(k) && quem?.papel === 'ajudante') {
      if (ve(k)) rena(c, k.x, k.y, t, 1.3, true)
    } else if (p.disfarcado(k)) {
      rena(c, k.x, k.y, t, 1.3, true)
      etiqueta(c, k, k.y + 24)
    } else if (k === quem || ve(k) || (quem?.papel === 'grinch' && k.papel === 'grinch')) token(c, p, k, t, k === quem)
  }
  grade(c)
  if (quem?.rota.length) {
    const d = quem.rota[quem.rota.length - 1]
    c.globalAlpha = 0.5 + Math.sin(t * 8) * 0.3; caixa(c, d.x - 4, d.y - 4, 8, 8, '#fff', 2); c.globalAlpha = 1
  }

  for (let i = 0; i < 90; i++) { // neve só do lado de fora
    const x = acaso(i + 1) * LARGURA + Math.sin(t * 0.6 + i) * 14, y = (acaso(i + 200) * ALTURA + t * (18 + (i % 5) * 7)) % ALTURA
    if (x < CASA.x - 8 || x > CASA.x + CASA.w + 8 || y < CASA.y - 8 || y > CASA.y + CASA.h + 8) bola(c, x, y, 1.2 + (i % 3) * 0.6, 'rgba(255,255,255,.75)')
  }

  if (quem) escurecer(c, larg, alt, cena, quem, z, ox, oy)
  if (p.frio()) geada(c, larg, alt, dpr, t)
  const breu = escuridao(p.agora)
  if (breu > 0) abertura(c, larg, alt, breu)
  else nomesDosComodos(c, z, ox, oy)
}

/** Nomes dos cômodos flutuando por cima de tudo, no meio de cada um (como no minimapa). Só no jogo, não na abertura. */
function nomesDosComodos(c: C, z: number, ox: number, oy: number) {
  c.setTransform(z, 0, 0, z, ox, oy)
  c.font = '700 22px Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '3px'
  c.fillStyle = 'rgba(255,255,255,.25)'
  for (const s of SALAS) {
    const nome = s.nome.toUpperCase(), corte = nome.lastIndexOf(' '), linhas = corte < 0 || c.measureText(nome).width < s.w - 24 ? [nome] : [nome.slice(0, corte), nome.slice(corte + 1)]
    linhas.forEach((l, i) => c.fillText(l, s.x + s.w / 2, s.y + s.h / 2 + (i - (linhas.length - 1) / 2) * 26))
  }
  c.letterSpacing = '0px'; c.textBaseline = 'alphabetic'
}

/** Fora do campo de visão fica escuro: dá para ver a planta, não quem está lá. */
function escurecer(c: C, larg: number, alt: number, { nevoa, partida: p }: Cena, quem: Token, z: number, ox: number, oy: number) {
  const k = 0.5, w = Math.ceil(larg * k), h = Math.ceil(alt * k)
  if (nevoa.width !== w || nevoa.height !== h) { nevoa.width = w; nevoa.height = h }
  const n = nevoa.getContext('2d')!
  n.setTransform(1, 0, 0, 1, 0, 0); n.globalCompositeOperation = 'copy'
  n.fillStyle = quem.papel === 'grinch' ? 'rgba(6,9,22,.62)' : p.tudoApagado() ? 'rgba(2,3,9,.97)' : 'rgba(6,9,22,.8)'; n.fillRect(0, 0, w, h)
  n.globalCompositeOperation = 'destination-out'
  n.setTransform(z * k, 0, 0, z * k, ox * k, oy * k)
  const r = quem.papel === 'ajudante' && p.semLuz(quem) ? ALCANCE.escuro : ALCANCE[quem.papel]
  const g = n.createRadialGradient(quem.x, quem.y, r * 0.55, quem.x, quem.y, r)
  g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent')
  n.fillStyle = g; n.beginPath()
  for (const q of visao(quem, r)) n.lineTo(q.x, q.y)
  n.closePath(); n.fill()
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(nevoa, 0, 0, larg, alt)
}

/** Aquecedor desligado: bordas congeladas e neve caindo na tela. */
function geada(c: C, larg: number, alt: number, dpr: number, t: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  const g = c.createRadialGradient(larg / 2, alt / 2, Math.min(larg, alt) * 0.35, larg / 2, alt / 2, Math.hypot(larg, alt) / 2)
  g.addColorStop(0, 'transparent'); g.addColorStop(1, 'rgba(190,232,255,.5)')
  c.fillStyle = g; c.fillRect(0, 0, larg, alt)
  for (let i = 0; i < 40; i++) {
    const v = 26 + (i % 6) * 11
    bola(c, acaso(i + 1) * larg + Math.sin(t * 0.8 + i) * 24 * dpr, (acaso(i + 90) * alt + t * v * dpr) % alt, (1.3 + (i % 4) * 0.6) * dpr, 'rgba(255,255,255,.7)')
  }
}

/** Minimapa: alas, luz e tokens do próprio lado (os ajudantes aparecem para todos). */
export function desenharMinimapa(c: C, w: number, h: number, p: Partida, quem: Token | null, t: number) {
  const k = w / CASA.w
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h)
  c.setTransform(k, 0, 0, k, -CASA.x * k, -CASA.y * k)
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(CASA.x, CASA.y, CASA.w, CASA.h)
  c.fillStyle = 'rgba(0,0,0,.35)' // ala sem luz: só mais escura, sem cor
  for (const s of SALAS) if (p.apagao.includes(s.ala)) c.fillRect(s.x, s.y, s.w, s.h)
  c.globalAlpha = 0.8
  for (const q of PAREDES) linha(c, '#dfe9ff', 7, ...q)
  c.globalAlpha = 1
  // No celular o minimapa é pequeno demais para texto: os nomes já estão nos cômodos.
  if (w / (window.devicePixelRatio || 1) > 200) {
    c.font = '600 45px Montserrat, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const s of SALAS) {
      const corte = s.nome.lastIndexOf(' '), linhas = corte < 0 ? [s.nome] : [s.nome.slice(0, corte), s.nome.slice(corte + 1)]
      c.fillStyle = p.apagao.includes(s.ala) ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.85)'
      linhas.forEach((l, i) => c.fillText(l, s.x + s.w / 2, s.y + s.h / 2 + (i - (linhas.length - 1) / 2) * 50))
    }
    c.textBaseline = 'alphabetic'
  }
  if (quem?.papel === 'ajudante') {
    const r = 24 + Math.sin(t * 5) * 5, marca = (q: Ponto) => poligono(c, [q.x, q.y - r, q.x + r, q.y, q.x, q.y + r, q.x - r, q.y], OURO)
    for (const f of LISTA_FERRAMENTAS) if (!quem.itens.includes(f) && p.precisa(quem, f)) marca(FERRAMENTAS[f])
    if (p.apagao.length) marca(DISJUNTOR)
  }
  for (const j of p.tokens) {
    if (j.papel === 'grinch' && quem?.papel === 'ajudante') continue
    const r = j === quem ? 34 + Math.sin(t * 5) * 5 : 26
    bola(c, j.x, j.y, r, j.fora ? '#7b86a3' : j.papel === 'grinch' ? '#4be08f' : j === quem ? '#fff' : '#ff5a6c')
  }
}

export const pontoNoMinimapa = (fx: number, fy: number): Ponto => ({ x: CASA.x + fx * CASA.w, y: CASA.y + fy * CASA.h })
