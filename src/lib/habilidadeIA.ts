import { supabase } from './supabase'
import { AREAS, ATTRIBUTES, EFFECTS, type AbilityDefinition, type Effect } from './abilityDefinition'
import { CONDITIONS } from './conditions'
import type { AbilityTier } from './diceEngine'

// 6.1: o formulário manda o que a habilidade faz e a IA (Groq, pela função /api/habilidade da Vercel)
// devolve um nome e uma descrição narrativa. Os números em negrito saem daqui, não da IA:
// a resposta é conferida e, se a IA tiver mudado ou esquecido algum, ele entra no fim.

const ALVO: Record<Effect['target'], string> = { enemy: 'um adversário', ally: 'um aliado', self: 'o próprio usuário' }
const ESTADO: Record<string, string> = { medo: 'Medo', imobilizacao: 'Imobilização', silencio: 'Silêncio', atordoamento: 'Atordoamento', marca: 'Marca', remover_penalidade: 'remove penalidades' }
const turnos = (n: number) => `**${n} ${n === 1 ? 'turno' : 'turnos'}**`

/** Trechos que precisam aparecer na descrição, já em negrito. */
export function fatosDaHabilidade(d: AbilityDefinition): string[] {
  const fatos: string[] = []
  for (const e of d.effects) {
    if ((e.kind === 'buff' || e.kind === 'debuff') && e.attribute && e.amount) fatos.push(`**${e.kind === 'buff' ? '+' : '-'}${e.amount} de ${ATTRIBUTES[e.attribute]}**`)
    if (e.kind === 'controle' && e.state) fatos.push(`**${ESTADO[e.state] ?? e.state}**`)
    if (e.kind === 'reacoes' && e.amount) fatos.push(`**+${e.amount} ${e.amount === 1 ? 'reação' : 'reações'}**`)
    if (e.duration && ['buff', 'debuff', 'controle', 'invocacao', 'reacoes', 'preparacao'].includes(e.kind)) fatos.push(turnos(e.duration))
    else if (e.duration && e.appliesElement && e.element) fatos.push(`**marca de ${e.element} por ${e.duration} ${e.duration === 1 ? 'turno' : 'turnos'}**`)
  }
  for (const id of d.condicoes ?? []) { const c = CONDITIONS[id]; if (c) fatos.push(`**${c.name}**`) }
  return [...new Set(fatos)]
}

/** O que vai para a IA: só o funcionamento, em palavras. */
export function resumoDaHabilidade(d: AbilityDefinition, tier: AbilityTier, level: number) {
  return {
    tier, nivel: level,
    alcance: d.area ? AREAS[d.area].label : 'Alvo único',
    efeitos: d.effects.map((e) => ({
      tipo: EFFECTS[e.kind], alvo: e.kind === 'invocacao' ? 'surge ao lado do usuário e luta junto' : d.area && e.target !== 'self' ? (e.target === 'enemy' ? 'todos os adversários na área' : 'todos os aliados na área') : ALVO[e.target], escala_com: ATTRIBUTES[e.scaler],
      ...(e.element ? { elemento: e.element, marca_elemental: e.appliesElement } : {}),
      ...(e.attribute ? { atributo: ATTRIBUTES[e.attribute] } : {}),
      ...(e.amount ? { valor: e.amount } : {}),
      ...(e.duration ? { duracao_turnos: e.duration } : {}),
      ...(e.state ? { estado: ESTADO[e.state] ?? e.state } : {}),
    })),
    danos_continuos: (d.condicoes ?? []).map((id) => CONDITIONS[id]?.name).filter(Boolean),
    particulas: !!d.particulas,
    ...(d.summonName ? { invocacao: d.summonName } : {}),
  }
}

/** Se a IA esqueceu ou mudou algum trecho em negrito, ele entra no fim da descrição. */
export function garantirFatos(descricao: string, fatos: string[]): string {
  const faltam = fatos.filter((f) => !descricao.includes(f))
  return faltam.length ? `${descricao.trim()}\n\nEfeitos: ${faltam.join(', ')}.` : descricao.trim()
}

export async function gerarNomeEDescricao(d: AbilityDefinition, tier: AbilityTier, level: number, nomeAtual: string): Promise<{ nome: string; descricao: string }> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Entre na sua conta para usar a IA.')
  const fatos = fatosDaHabilidade(d)
  let resposta: Response
  try {
    resposta = await fetch('/api/habilidade', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ habilidade: resumoDaHabilidade(d, tier, level), fatos, nome: nomeAtual.trim() || null }),
    })
  } catch {
    throw new Error('Sem conexão com a IA. Tente de novo.')
  }
  const corpo = await resposta.json().catch(() => null) as { nome?: string; descricao?: string; erro?: string } | null
  if (!resposta.ok || !corpo?.nome || !corpo.descricao) throw new Error(corpo?.erro ?? 'A IA não respondeu agora. Escreva à mão ou tente de novo.')
  return { nome: corpo.nome.slice(0, 100), descricao: garantirFatos(corpo.descricao, fatos).slice(0, 2000) }
}
