import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronRight, Trash2 } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { withPortraits, type CombatMetric, type CombatResult } from '@/lib/combatMetrics'
import Reveal from '@/components/Reveal'
import GlowCard from '@/components/GlowCard'
import VttSummary from '@/components/vtt/VttSummary'

const RESULT: Record<CombatResult, { label: string; className: string }> = {
  vitoria: { label: 'Vitória', className: 'border-emerald-400/50 text-emerald-300' },
  derrota: { label: 'Derrota', className: 'border-red-400/50 text-red-300' },
  encerrado: { label: 'Encerrado', className: 'border-neutral-600 text-neutral-300' },
}
const PAGE = 30
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** "Lobo ×3, Wisp": inimigos repetidos contam juntos. */
function enemyNames(m: CombatMetric) {
  const count = new Map<string, number>()
  for (const e of m.enemies) { const n = e.name.replace(/ #?\d+$/, ''); count.set(n, (count.get(n) ?? 0) + 1) }
  return [...count].map(([n, c]) => (c > 1 ? n + ' ×' + c : n)).join(', ') || 'Sem inimigos'
}

/** 4.8: histórico dos combates encerrados. Todos leem; só o mestre exclui. */
export default function Metricas() {
  const { isMestre } = useAuth()
  const [items, setItems] = useState<CombatMetric[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<CombatMetric | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const load = useCallback(async (from: number) => {
    const { data, error } = await supabase.from('combat_metrics').select('*').order('ended_at', { ascending: false }).range(from, from + PAGE - 1)
    if (error) { setError('Não foi possível carregar as Estatísticas: ' + error.message); setItems((prev) => prev ?? []); return }
    const rows = (data as CombatMetric[] | null) ?? []
    setError(null)
    setMore(rows.length === PAGE)
    setItems((prev) => (from ? [...(prev ?? []), ...rows] : rows))
  }, [])
  useEffect(() => { void load(0) }, [load])
  const close = useCallback(() => setOpen(null), [])
  // Abre na hora com os números; os retratos entram em seguida.
  async function show(m: CombatMetric) {
    setOpen(m)
    const summary = await withPortraits(m.id, m.summary)
    setOpen((prev) => (prev?.id === m.id ? { ...m, summary } : prev))
  }

  async function remove(m: CombatMetric) {
    if (!window.confirm('Excluir o combate de ' + when(m.ended_at) + '? Não dá para desfazer.')) return
    setDeleting(m.id)
    const { error } = await supabase.from('combat_metrics').delete().eq('id', m.id)
    setDeleting(null)
    if (error) { setError('Não foi possível excluir: ' + error.message); return }
    setItems((prev) => prev?.filter((x) => x.id !== m.id) ?? null)
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link to="/player" className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white"><ArrowLeft size={14} /> Voltar</Link>
      <Reveal trigger="mount">
        <h1 className="font-title text-2xl font-bold">Estatísticas</h1>
        <p className="mt-1 font-body text-sm text-neutral-400">Todos os combates encerrados. Toque em um para ver o resumo.</p>
      </Reveal>
      {error && <p role="alert" className="mt-4 font-body text-sm text-red-300">{error}</p>}

      <ul className="mt-6 flex flex-col gap-2">
        {items === null && <li className="font-body text-sm text-neutral-500">Carregando…</li>}
        {items?.length === 0 && !error && <li className="font-body text-sm text-neutral-400">Nenhum combate salvo ainda. O próximo que o mestre encerrar aparece aqui.</li>}
        {items?.map((m) => (
          <li key={m.id}>
            <GlowCard contentClassName="flex items-center gap-2 p-3">
              <button onClick={() => void show(m)} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={'shrink-0 rounded border px-1.5 py-0.5 font-body text-[12px] ' + RESULT[m.result].className}>{RESULT[m.result].label}</span>
                    <span className="min-w-0 truncate font-title font-semibold text-neutral-100">{enemyNames(m)}</span>
                  </span>
                  <span className="mt-1 block font-body text-xs text-neutral-400">{when(m.ended_at)} · {m.summary.rounds} {m.summary.rounds === 1 ? 'rodada' : 'rodadas'} · {m.summary.teamDamage.toLocaleString('pt-BR')} de dano{m.summary.mvp ? ' · MVP ' + m.summary.mvp.name : ''}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-neutral-500 transition-transform duration-300 group-hover:translate-x-0.5" />
              </button>
              {isMestre && (
                <button onClick={() => void remove(m)} disabled={deleting === m.id} aria-label={'Excluir combate de ' + when(m.ended_at)} title="Excluir" className="flex h-10 w-10 shrink-0 items-center justify-center text-neutral-500 transition-colors hover:text-red-300 disabled:opacity-40"><Trash2 size={16} /></button>
              )}
            </GlowCard>
          </li>
        ))}
      </ul>
      {more && <button onClick={() => void load(items?.length ?? 0)} className="mt-4 rounded border border-neutral-700 px-4 py-2 font-body text-sm text-neutral-300 hover:text-white">Ver mais antigos</button>}

      {open && <VttSummary summary={open.summary} onClose={close} history title={RESULT[open.result].label + ' · ' + when(open.ended_at)} />}
    </div>
  )
}
