// 6.1: gera nome e descrição de habilidade com a Groq. Roda na Vercel (a chave fica no servidor,
// na variável GROQ_API_KEY, e nunca chega ao navegador). Só atende quem está logado no site.
export const config = { runtime: 'edge' }

const MODELO = 'openai/gpt-oss-120b'

const INSTRUCOES = `Você nomeia e descreve habilidades do RPG de mesa de ficção científica "Declínio da Luz", em português do Brasil.
Responda só com JSON: {"nome": "...", "descricao": "..."}.
- nome: 1 a 4 palavras, evocativo, sem aspas, sem repetir o nome do elemento ao pé da letra.
- descricao: 2 a 4 frases curtas e narrativas que contam o que a habilidade faz em combate (alvo, alcance, efeitos e duração).
- Use os trechos da lista "fatos" exatamente como vierem, com os ** do negrito, sem mudar números nem palavras.
- Escreva os nomes de elementos, atributos e estados exatamente como vierem nos dados.
- Descreva só o que está nos dados. Não invente efeitos, comportamentos, números ou regras (nada de proteger, interceptar, drenar etc. se não estiver lá). Não fale de dados, fórmulas nem porcentagens.
- Se vier "nome" preenchido, use-o como inspiração.`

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

  const groq = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODELO, temperature: 0.8, max_tokens: 1200, reasoning_effort: 'low',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: INSTRUCOES },
        { role: 'user', content: JSON.stringify({ habilidade: pedido.habilidade, fatos: pedido.fatos, nome: pedido.nome ?? null }) },
      ],
    }),
  }).catch(() => null)
  if (!groq?.ok) return json({ erro: groq?.status === 429 ? 'A IA está ocupada. Tente em alguns segundos.' : 'A IA não respondeu agora. Tente de novo.' }, 502)

  const dados = await groq.json().catch(() => null) as { choices?: { message?: { content?: string } }[] } | null
  try {
    const r = JSON.parse(dados?.choices?.[0]?.message?.content ?? '') as { nome?: unknown; descricao?: unknown }
    if (typeof r.nome !== 'string' || typeof r.descricao !== 'string' || !r.nome.trim() || !r.descricao.trim()) throw new Error()
    return json({ nome: r.nome.trim().replace(/^["“]|["”]$/g, ''), descricao: r.descricao.trim() })
  } catch {
    return json({ erro: 'A IA respondeu fora do formato. Tente de novo.' }, 502)
  }
}
