// Céu dos Destinos 2.0: todos os planetas e a fenda num único canvas WebGL. Parte da ideia
// do SignalOrb (névoa de duas cores numa esfera), refeita com superfície própria por mundo.
// Um contexto só pesa bem menos do que um por planeta.

/** Tipo da superfície: oceano e nuvens, faixas de gás, rocha, gelo rachado ou nuvem densa. */
export type Superficie = 'terra' | 'gas' | 'rocha' | 'gelo' | 'nuvem'
export interface Astro {
  id: string
  tipo: Superficie
  /** Claro, médio e fundo. */
  cores: [string, string, string]
  semente: number
  giro: number
  inclina: number
  /** Raio interno, externo, achatamento e ângulo do anel. */
  anel?: [number, number, number, number]
  bloqueado: boolean
}
/** Posição em pixels do palco. */
export interface Lugar { x: number; y: number; r: number }

const VERTICE = `#version 300 es
uniform vec4 caixa; uniform vec2 ext; out vec2 v;
void main(){ vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; v = q * ext; gl_Position = vec4(caixa.xy + q * caixa.zw, 0.0, 1.0); }`

const RUIDO = `
uniform highp sampler3D sorteio;
float acaso(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
// Os sorteios já vêm prontos numa textura 3D: uma leitura no lugar de oito contas.
float ruido(vec3 p){ vec3 i = floor(p), f = p - i; return texture(sorteio, (i + f*f*(3.0 - 2.0*f) + 8.5) / 64.0).r; }
float nuvem(vec3 p){ return ruido(p) + 0.5*ruido(p*2.03 + 7.1) + 0.25*ruido(p*4.11 + 3.7) + 0.125*ruido(p*8.3 + 1.9); }`

const PLANETA = `#version 300 es
precision highp float;
in vec2 v; out vec4 cor;
uniform float t, semente, giro, inclina, preso, foco, px; uniform int tipo;
uniform vec3 claro, medio, fundo, luz; uniform vec4 anel;
${RUIDO}
vec3 superficie(vec3 s){
  vec3 q = s + semente;
  if (tipo == 0) {
    float terra = smoothstep(0.0, 0.1, nuvem(q*1.55) + 0.05);
    float relevo = nuvem(q*4.2);
    vec3 mar = mix(fundo, medio, 0.55 + 0.6*nuvem(q*2.1));
    vec3 c = mix(mar, mix(claro*0.62, claro, 0.5 + relevo), terra);
    float ar = smoothstep(0.02, 0.5, nuvem(q*vec3(1.9, 3.6, 1.9) + vec3(t*0.05, 0.0, 0.0) + 0.7*nuvem(q*2.0)) + 0.12);
    return mix(c, vec3(0.93, 1.0, 0.99), ar*0.72);
  }
  if (tipo == 1) {
    float torce = nuvem(vec3(q.x*1.6, q.y*4.0, q.z*1.6) + vec3(t*0.05, 0.0, 0.0));
    float y = s.y*7.5 + torce*1.15;
    float f = 0.5 + 0.5*sin(y*1.7), g = 0.5 + 0.5*sin(y*3.9 + 1.7);
    vec3 c = mix(medio, claro, smoothstep(0.2, 0.85, f));
    c = mix(c, fundo, 0.5*smoothstep(0.55, 1.0, g)*(1.0 - 0.6*f));
    return c + 0.16*claro*nuvem(q*vec3(3.0, 13.0, 3.0));
  }
  if (tipo == 2) {
    float h = nuvem(q*1.9), m = nuvem(q*5.5);
    vec3 c = mix(fundo, medio, smoothstep(-0.38, 0.16, h + 0.25*m));
    c = mix(c, claro, smoothstep(0.0, 0.52, h + 0.42*m));
    float cratera = smoothstep(0.045, 0.0, abs(ruido(q*4.4) - 0.17));
    return c*(1.0 - 0.28*cratera);
  }
  if (tipo == 3) {
    float d = nuvem(q*1.7);
    float risco = smoothstep(0.05, 0.0, abs(ruido(q*2.6 + d))) + 0.6*smoothstep(0.04, 0.0, abs(ruido(q*4.9 - d*1.4)));
    return mix(mix(medio, claro, smoothstep(-0.3, 0.45, d)), fundo, min(0.72, risco*0.6));
  }
  float a = nuvem(q*1.3 + vec3(t*0.04, 0.0, 0.0));
  float b = nuvem(q*vec3(1.5, 3.4, 1.5) + a*1.8 - vec3(t*0.05, 0.0, 0.0));
  return mix(mix(fundo, medio, smoothstep(-0.5, 0.15, b)), claro, smoothstep(-0.05, 0.55, b + 0.4*a));
}
mat2 gira(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main(){
  float r = length(v);
  vec4 aro = vec4(0.0); bool frente = false;
  if (anel.y > 0.0) {
    vec2 q = gira(-anel.w) * v; frente = q.y < 0.0;
    float k = length(vec2(q.x, q.y / anel.z)), u = (k - anel.x) / (anel.y - anel.x);
    if (u > 0.0 && u < 1.0) {
      float faixa = 0.55 + 0.45*sin(u*37.0) * sin(u*13.0 + 1.0) + 0.5*ruido(vec3(u*46.0, 1.0, 1.0));
      float vao = 1.0 - 0.88*smoothstep(0.035, 0.012, abs(u - 0.66));
      float forca = clamp(faixa*vao, 0.05, 1.0) * smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.9, u);
      // Sombra do planeta sobre a parte de trás do anel.
      float sombra = smoothstep(0.75, 1.15, length(v + luz.xy*1.25));
      aro = vec4(mix(medio, claro, faixa) * (0.35 + 0.65*sombra), 0.82*forca);
    }
  }
  // Canto vazio do quadro: nada a calcular.
  if (r > 1.4 && aro.a == 0.0) { cor = vec4(0.0); return; }
  float borda = 1.0 - smoothstep(1.0 - 1.5*px, 1.0, r);
  vec3 c = vec3(0.0); float al = 0.0;
  if (borda > 0.0) {
    float z = sqrt(max(0.0, 1.0 - r*r)); vec3 n = vec3(v, z), s = n;
    s.xy = gira(inclina) * s.xy;
    s.xz = gira(t*giro) * s.xz;
    float dia = dot(n, luz), acesa = smoothstep(-0.28, 0.95, dia), casca = 1.0 - z;
    c = superficie(s) * (0.06 + 1.12*acesa);
    c = mix(c, claro, 0.2*smoothstep(0.55, 1.0, dia));
    c += claro * pow(casca, 2.6) * (0.10 + 0.95*acesa);
    c += medio * casca * 0.16;
    al = borda;
  }
  if (r > 1.0 - 1.5*px) {
    float lado = 0.25 + 0.75*smoothstep(-0.5, 0.9, dot(v/r, luz.xy));
    float some = 1.0 - smoothstep(1.2, 1.4, r);
    float halo = exp(-(r - 1.0)*11.0) * 0.42 * lado * some * (1.0 - borda) * (tipo == 2 ? 0.45 : 1.0);
    c = c*al + claro*halo; al += halo*0.55;
  }
  vec4 f = vec4(c, al);
  if (aro.a > 0.0) { vec4 p = vec4(aro.rgb*aro.a, aro.a); f = frente ? p + f*(1.0 - p.a) : f + p*(1.0 - f.a); }
  if (preso > 0.0) {
    float n = nuvem(vec3(v*1.5 + vec2(t*0.05, semente), t*0.06));
    float veu = mix(0.2 + 0.46*smoothstep(-0.32, 0.42, n), 0.9, foco*0.75);
    f.rgb = mix(vec3(dot(f.rgb, vec3(0.3, 0.6, 0.1))), f.rgb, 0.62 + 0.38*foco) * mix(1.0, veu, preso);
  } else f.rgb *= 1.0 + 0.16*foco;
  f.rgb += (acaso(vec3(gl_FragCoord.xy, 1.0)) - 0.5) * 0.02 * f.a;
  cor = clamp(f, 0.0, 1.0);
}`

const FENDA = `#version 300 es
precision highp float;
in vec2 v; out vec4 cor; uniform float t;
${RUIDO}
void main(){
  // y vai de -1 a 1 na altura da fenda; x está na mesma escala.
  float ponta = max(0.0, 1.0 - v.y*v.y);
  float torto = 0.17*nuvem(vec3(v.y*2.1, 3.0, t*0.10)) + 0.045*nuvem(vec3(v.y*9.0, 9.0, t*0.35));
  float x = v.x - torto - v.y*0.12;
  float larg = 0.075*pow(ponta, 1.5)*(1.0 + 1.1*nuvem(vec3(v.y*5.0, 1.0, t*0.3)));
  float d = abs(x) - larg;
  float fio = nuvem(vec3(x*13.0, v.y*3.2 - t*0.42, t*0.2));
  float miolo = smoothstep(0.012, -0.014, d);
  float dentro = 0.97 + 0.42*fio;
  float brilho = 0.0105/(abs(d) + 0.010) * smoothstep(0.0, 0.35, ponta);
  float halo = exp(-max(d, 0.0)*7.5) * 0.36 * ponta;
  // Raios finos que saem dos lados.
  float raio = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i), s = i == 1 ? -1.0 : 1.0, base = -0.42 + 0.42*k;
    float a = x*s, y = v.y - base - a*(0.55 - 0.5*k) - 0.16*nuvem(vec3(a*7.0, k*5.0, floor(t*5.0 + k)*1.7));
    float vivo = smoothstep(0.12, 0.34, ruido(vec3(k*9.0, 2.0, t*1.1)));
    raio += vivo * step(0.0, a) * smoothstep(0.46, 0.05, a) * 0.0032/(abs(y) + 0.0036);
  }
  // Poeira de energia flutuando para fora.
  vec2 g = vec2(v.x*15.0 - sign(v.x)*t*0.5, v.y*15.0 + t*0.35), c = floor(g); float q = acaso(vec3(c, 4.0));
  float po = step(0.93, q) * smoothstep(0.17, 0.0, length(fract(g) - 0.5)) * exp(-abs(x)*4.5) * ponta * (0.5 + 0.5*sin(t*2.0 + q*90.0));
  float respira = 0.9 + 0.1*sin(t*1.7);
  float forca = (brilho + halo*(0.8 + 0.5*fio) + raio + po) * respira;
  float some = smoothstep(1.0, 0.6, abs(v.x)/0.7) * smoothstep(1.12, 0.9, abs(v.y));
  vec3 luz = vec3(0.80, 0.90, 1.0)*forca*some*(1.0 - 0.72*miolo) + vec3(1.0)*miolo*dentro*some;
  cor = vec4(min(luz, 1.0), clamp(miolo + forca*0.35*some, 0.0, 1.0));
}`

/** Mesma conta de `acaso` nos pontos inteiros de -8 a 55, que cobrem as formas grandes dos mundos. */
function sortear(gl: WebGL2RenderingContext) {
  const n = 64, v = new Float32Array(n * n * n), fr = (x: number) => x - Math.floor(x)
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = fr((x - 8) * 0.1031), b = fr((y - 8) * 0.103), c = fr((z - 8) * 0.0973)
    const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33)
    v[i++] = fr((a + b + 2 * d) * (c + d)) - 0.5
  }
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, tex)
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, n, n, n, 0, gl.RED, gl.FLOAT, v)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}

const TIPOS: Superficie[] = ['terra', 'gas', 'rocha', 'gelo', 'nuvem']
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

function programa(gl: WebGL2RenderingContext, fragmento: string) {
  const p = gl.createProgram()
  if (!p) return null
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, fragmento]] as const) {
    const s = gl.createShader(tipo)
    if (!s) return null
    gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
  const u: Record<string, WebGLUniformLocation> = {}
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
    const { name } = gl.getActiveUniform(p, i)!
    u[name] = gl.getUniformLocation(p, name)!
  }
  return { p, u }
}

export interface Ceu {
  posicionar(largura: number, altura: number, lugares: Record<string, Lugar>, fenda: Lugar): void
  focar(id: string | null): void
  fechar(): void
}

/** `null` se o aparelho não tiver WebGL 2: a página usa o gradiente simples. */
export function abrirCeu(tela: HTMLCanvasElement, astros: Astro[], rolagem: HTMLElement): Ceu | null {
  const gl = tela.getContext('webgl2', { antialias: false, depth: false })
  if (!gl) return null
  let planeta = programa(gl, PLANETA), fenda = programa(gl, FENDA)
  if (!planeta || !fenda) return null
  let sorteio = sortear(gl)
  const calmo = window.matchMedia('(prefers-reduced-motion: reduce)')
  const foco: Record<string, number> = {}
  let focado: string | null = null, larg = 1, alt = 1, lugares: Record<string, Lugar> = {}, fresta: Lugar = { x: 0, y: 0, r: 1 }
  let quadro = 0, antes = 0, pintou = 0, t = 20, nitidez = Math.min(window.devicePixelRatio || 1, 1.5), lentos = 0, contados = 0

  const medir = () => { tela.width = Math.round(larg * nitidez); tela.height = Math.round(alt * nitidez); pintou = 0 }
  const caixa = (u: Record<string, WebGLUniformLocation>, l: Lugar, mx: number, my: number) => {
    gl.uniform4f(u.caixa, (l.x / larg) * 2 - 1, 1 - (l.y / alt) * 2, (mx / larg) * 2, (my / alt) * 2)
  }
  const aparece = (l: Lugar, m: number) => {
    const y = l.y - rolagem.scrollTop
    return y + m > -40 && y - m < rolagem.clientHeight + 40
  }
  const pintar = () => {
    if (!planeta || !fenda) return
    gl.viewport(0, 0, tela.width, tela.height)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(planeta.p)
    const { u } = planeta
    gl.uniform1f(u.t, t)
    for (const a of astros) {
      const l = lugares[a.id], ext = a.anel ? a.anel[1] + 0.05 : 1.4
      if (!l || !aparece(l, l.r * ext)) continue
      caixa(u, l, l.r * ext, l.r * ext)
      gl.uniform2f(u.ext, ext, ext)
      gl.uniform1i(u.tipo, TIPOS.indexOf(a.tipo))
      gl.uniform1f(u.semente, a.semente); gl.uniform1f(u.giro, a.giro); gl.uniform1f(u.inclina, a.inclina)
      gl.uniform1f(u.preso, a.bloqueado ? 1 : 0); gl.uniform1f(u.foco, foco[a.id] ?? 0); gl.uniform1f(u.px, 1 / (l.r * nitidez))
      gl.uniform3fv(u.claro, rgb(a.cores[0])); gl.uniform3fv(u.medio, rgb(a.cores[1])); gl.uniform3fv(u.fundo, rgb(a.cores[2]))
      gl.uniform4fv(u.anel, a.anel ?? [0, 0, 1, 0])
      // A fenda é a fonte de luz: cada mundo é iluminado do lado dela.
      const dx = fresta.x - l.x, dy = l.y - fresta.y, d = Math.hypot(dx, dy) || 1, n = Math.hypot(0.78, 0.62)
      gl.uniform3f(u.luz, (dx / d) * 0.78 / n, (dy / d) * 0.78 / n, 0.62 / n)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    if (aparece(fresta, fresta.r * 1.12)) {
      gl.useProgram(fenda.p)
      caixa(fenda.u, fresta, fresta.r * 0.7, fresta.r * 1.12)
      gl.uniform2f(fenda.u.ext, 0.7, 1.12); gl.uniform1f(fenda.u.t, t)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
  const rodar = (agora: number) => {
    quadro = requestAnimationFrame(rodar)
    const passou = antes ? agora - antes : 16
    antes = agora
    const dt = Math.min(0.05, passou / 1000)
    t += dt
    let mudando = false
    for (const a of astros) {
      const falta = Number(focado === a.id) - (foco[a.id] ?? 0)
      foco[a.id] = Math.abs(falta) < 0.01 ? Number(focado === a.id) : (foco[a.id] ?? 0) + falta * (1 - Math.exp(-dt * 8))
      if (falta) mudando = true
    }
    // Aparelho lento: baixa a nitidez aos poucos em vez de travar.
    if (passou < 400) { contados++; if (passou > 27) lentos++ }
    if (contados >= 60) {
      if (lentos > 20 && nitidez > 0.6) { nitidez = Math.max(0.6, nitidez * 0.78); medir() }
      contados = lentos = 0
    }
    // Os mundos giram menos de meio pixel por quadro: 30 desenhos por segundo bastam. Só o
    // realce do mouse usa a taxa cheia da tela.
    if (!mudando && pintou && agora - pintou < 29) return
    pintou = agora
    pintar()
  }
  const ligar = () => {
    cancelAnimationFrame(quadro); quadro = 0; antes = 0
    if (calmo.matches) { for (const a of astros) foco[a.id] = Number(focado === a.id); pintar() } else quadro = requestAnimationFrame(rodar)
  }
  const parado = () => { if (calmo.matches) pintar() }
  const perdeu = (e: Event) => { e.preventDefault(); cancelAnimationFrame(quadro); planeta = fenda = null }
  const voltou = () => { planeta = programa(gl, PLANETA); fenda = programa(gl, FENDA); sorteio = sortear(gl); ligar() }
  calmo.addEventListener('change', ligar)
  rolagem.addEventListener('scroll', parado, { passive: true })
  tela.addEventListener('webglcontextlost', perdeu); tela.addEventListener('webglcontextrestored', voltou)
  return {
    posicionar: (l, a, onde, f) => { larg = l; alt = a; lugares = onde; fresta = f; medir(); ligar() },
    focar: (id) => { focado = id; if (calmo.matches) ligar() },
    fechar: () => {
      cancelAnimationFrame(quadro)
      calmo.removeEventListener('change', ligar); rolagem.removeEventListener('scroll', parado)
      tela.removeEventListener('webglcontextlost', perdeu); tela.removeEventListener('webglcontextrestored', voltou)
      gl.deleteTexture(sorteio)
      if (planeta) gl.deleteProgram(planeta.p)
      if (fenda) gl.deleteProgram(fenda.p)
    },
  }
}
