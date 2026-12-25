// 6.1: gera nome e descrição de habilidade com a Groq. Roda na Vercel (a chave fica no servidor,
// na variável GROQ_API_KEY, e nunca chega ao navegador). Só atende quem está logado no site.
export const config = { runtime: 'edge' }

const MODELO = 'openai/gpt-oss-120b'

const INSTRUCOES = `Você nomeia e descreve habilidades do RPG de mesa de ficção científica "Declínio da Luz", em português do Brasil.
Responda só com JSON: {"nome": "...", "descricao": "..."}.
Siga o guia do mundo e de estilo que vem abaixo (base de conhecimento).
- nome: em português do Brasil, 1 a 4 palavras, no estilo dos exemplos do guia, sem aspas, sem copiar um exemplo ao pé da letra e sem repetir o nome do elemento.
- descricao: 2 a 3 frases. A primeira é um toque narrativo curto, uma imagem do golpe no mundo do Declínio. As outras dizem com clareza o que a habilidade faz (alvo, alcance, efeitos e duração).
- Use os trechos da lista "fatos" exatamente como vierem, com os ** do negrito, sem mudar números nem palavras.
- Escreva os nomes de elementos, atributos e estados exatamente como vierem nos dados. Cuide da concordância de gênero e número.
- Descreva só o que está nos dados. Não invente efeitos, comportamentos, números ou regras (nada de proteger, interceptar, drenar etc. se não estiver lá). Não fale de dados, fórmulas nem porcentagens.
- Se vier "nome" preenchido, use-o como inspiração.`

// Guia curto, usado se a base do banco (patch 52) não responder.
const GUIA_RESERVA = 'Mundo: ficção científica sombria, Matéria Negra, Última Cidade, Vigias Elementalistas que usam tecnologia. Elementos: Élix (raio), Gaia (natureza), Galeo (vento), Glácis (gelo), Granite (terra), Ignis (fogo), Marine (água), Umbra (escuridão), Lexus (luz). Nomes curtos e sonoros em português, no estilo de golpes de Star Rail e Destiny 2, sem copiá-los.'
let guia: { texto: string; em: number } | null = null
/** Base de conhecimento (tabela ia_conhecimento, chave habilidades). Guardada por 5 minutos. */
async function lerGuia(url: string, anon: string, token: string): Promise<string> {
  if (guia && Date.now() - guia.em < 5 * 60_000) return guia.texto
  const r = await fetch(`${url}/rest/v1/ia_conhecimento?chave=eq.habilidades&select=texto`, { headers: { apikey: anon, authorization: token } }).catch(() => null)
  const linhas = r?.ok ? await r.json().catch(() => null) as { texto?: string }[] | null : null
  const texto = linhas?.[0]?.texto?.slice(0, 12000)
  if (!texto) return GUIA_RESERVA
  guia = { texto, em: Date.now() }
  return texto
}

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } })

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405)
  const chave = process.env.GROQ_API_KEY
  const url = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!chave || !url || !anon) return json({ erro: 'A IA ainda não foi configurada no servidor (GROQ_API_KEY).' }, 503)

  // Só quem tem sessão no site.
  const token = req.headers.get('authorization') ?? ''
  const quem = await fetch(`${url}/auth/v1/user`, { headers: { authorization: token, apikey: anon } }).catch(() => null)
  if (!quem?.ok) return json({ erro: 'Entre na sua conta para usar a IA.' }, 401)

  const texto = await req.text()
  if (texto.length > 8000) return json({ erro: 'Habilidade grande demais para a IA.' }, 413)
  let pedido: { habilidade?: unknown; fatos?: unknown; nome?: unknown }
  try { pedido = JSON.parse(texto) } catch { return json({ erro: 'Pedido inválido.' }, 400) }
  if (!pedido.habilidade || !Array.isArray(pedido.fatos)) return json({ erro: 'Pedido inválido.' }, 400)

  const base = await lerGuia(url, anon, token)
  const mensagens = [
    { role: 'system', content: INSTRUCOES + '\n\n--- BASE DE CONHECIMENTO ---\n' + base },
    { role: 'user', content: JSON.stringify({ habilidade: pedido.habilidade, fatos: pedido.fatos, nome: pedido.nome ?? null }) },
  ]
  // Até 2 tentativas: se o nome for igual a um exemplo do guia, pede outro.
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const groq = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODELO, temperature: 0.9, max_tokens: 1200, reasoning_effort: 'low', response_format: { type: 'json_object' }, messages: mensagens }),
    }).catch(() => null)
    if (!groq?.ok) return json({ erro: groq?.status === 429 ? 'A IA está ocupada. Tente em alguns segundos.' : 'A IA não respondeu agora. Tente de novo.' }, 502)
    const dados = await groq.json().catch(() => null) as { choices?: { message?: { content?: string } }[] } | null
    const bruto = dados?.choices?.[0]?.message?.content ?? ''
    let r: { nome?: unknown; descricao?: unknown }
    try { r = JSON.parse(bruto) } catch { r = {} }
    if (typeof r.nome !== 'string' || typeof r.descricao !== 'string' || !r.nome.trim() || !r.descricao.trim()) continue
    const nome = r.nome.trim().replace(/^["“]|["”]$/g, '')
    if (tentativa === 0 && base.toLowerCase().includes(nome.toLowerCase())) {
      mensagens.push({ role: 'assistant', content: bruto }, { role: 'user', content: `"${nome}" é um exemplo do guia. Crie outro nome, original, no mesmo estilo, e devolva o JSON completo de novo.` })
      continue
    }
    return json({ nome, descricao: r.descricao.trim() })
  }
  return json({ erro: 'A IA respondeu fora do formato. Tente de novo.' }, 502)
}
