import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Crown, HeartPulse, Shield, Swords, Zap, X } from 'lucide-react'
import type { AllyStats, CombatSummary, Highlight } from '@/lib/combatSummary'

const fmt = (n: number) => n.toLocaleString('pt-BR')
const REDUCED = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Conta de 0 até o valor (~600 ms, só transform de texto; sem lib). */
function useCountUp(value: number, ms = 600) {
  const [n, setN] = useState(REDUCED ? value : 0)
  useEffect(() => {
    if (REDUCED) { setN(value); return }
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      setN(Math.round(value * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return n
}

function Portrait({ ally, size }: { ally: AllyStats; size: string }) {
  return (
    <div className={'shrink-0 overflow-hidden rounded-full border border-neutral-600 bg-neutral-900 ' + size}>
      {ally.portraitUrl
        ? <img src={ally.portraitUrl} alt="" className="h-full w-full object-cover" />
        : <span className="flex h-full w-full items-center justify-center font-body text-xs text-neutral-400">{ally.name.slice(0, 2).toUpperCase()}</span>}
    </div>
  )
}

const ICON: Record<Highlight['key'], typeof Swords> = { dano: Swords, golpe: Zap, muralha: Shield, suporte: HeartPulse }

function HighlightCard({ h }: { h: Highlight }) {
  const value = useCountUp(h.value)
  const Icon = ICON[h.key]
  return (
    <div className="vtt-summary-card flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/80 p-3">
      <Portrait ally={h.ally} size="h-10 w-10" />
      <div className="min-w-0">
        <p className="flex items-center gap-1 font-body text-[11px] uppercase tracking-wide text-neutral-500"><Icon size={12} /> {h.title}</p>
        <p className="truncate font-body text-sm text-neutral-200">{h.ally.name}</p>
        <p className="font-title text-lg font-bold leading-tight tabular-nums text-white">{fmt(value)}</p>
        <p className="font-body text-[11px] text-neutral-500">{h.hint}</p>
      </div>
    </div>
  )
}

export default function VttSummary({ summary, onClose, title = 'Fim do combate', history = false }: { summary: CombatSummary | 'loading'; onClose: () => void; title?: string; /** Aberto pelas Estatísticas: só fecha. */ history?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const mvpScore = useCountUp(summary !== 'loading' && summary.mvp ? summary.mvp.score : 0, 800)

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-neutral-950/60 p-3 backdrop-blur-md" role="dialog" aria-modal aria-label="Resumo do combate" onClick={onClose}>
      <div className="vtt-summary relative max-h-full w-full max-w-xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-950 p-4 shadow-2xl short:max-w-3xl short:p-3" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} aria-label="Fechar" className="absolute right-3 top-3 rounded-full p-1 text-neutral-500 transition-colors hover:text-white"><X size={18} /></button>
        <p className="font-body text-[11px] uppercase tracking-[0.2em] text-violet-300">{title}</p>
        {summary === 'loading' ? (
          <p className="mt-6 pb-6 text-center font-body text-sm text-neutral-500">Somando o combate…</p>
        ) : (
          <>
            <p className="mt-1 font-body text-xs text-neutral-500">{summary.rounds} {summary.rounds === 1 ? 'rodada' : 'rodadas'} · {fmt(summary.teamDamage)} de dano do grupo</p>

            <div className="short:grid short:grid-cols-[1fr_1.4fr] short:gap-3">
              {summary.mvp ? (
                <div className="vtt-summary-card mt-3 flex items-center gap-4 rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-950/60 to-neutral-950 p-4 short:flex-col short:justify-center short:text-center">
                  <div className="relative">
                    <Portrait ally={summary.mvp} size="h-16 w-16 short:h-14 short:w-14" />
                    <Crown size={20} className="absolute -top-3 left-1/2 -translate-x-1/2 text-amber-300" fill="currentColor" />
                  </div>
                  <div>
                    <p className="font-body text-[11px] uppercase tracking-[0.2em] text-amber-200">MVP do combate</p>
                    <p className="font-title text-2xl font-bold">{summary.mvp.name}</p>
                    <p className="font-body text-xs text-neutral-400"><span className="tabular-nums text-white">{fmt(mvpScore)}</span> pontos</p>
                  </div>
                </div>
              ) : (
                <p className="mt-4 font-body text-sm text-neutral-500">Nenhuma ação registrada neste combate.</p>
              )}

              <div className="mt-3 grid gap-2 sm:grid-cols-3 short:grid-cols-1">
                {summary.highlights.map((h) => <HighlightCard key={h.key} h={h} />)}
              </div>
            </div>

            {summary.allies.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full font-body text-xs tabular-nums">
                  <thead className="text-neutral-500">
                    <tr className="text-right [&>th:first-child]:text-left">
                      <th className="py-1 font-normal">Personagem</th>
                      <th className="py-1 font-normal">Dano</th>
                      <th className="py-1 font-normal">Dano/turno</th>
                      <th className="py-1 font-normal">Cura/escudo</th>
                      <th className="py-1 font-normal">Recebido</th>
                      <th className="py-1 font-normal">Pontos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.allies.map((a) => (
                      <tr key={a.participantId} className="border-t border-neutral-900 text-right text-neutral-300">
                        <td className="py-1.5 text-left">{a.name}{!a.survived && <span className="ml-1 text-red-400/80">(caiu)</span>}</td>
                        <td>{fmt(a.damage)}</td>
                        <td>{fmt(a.damagePerTurn)}</td>
                        <td>{fmt(a.healing)}</td>
                        <td>{fmt(a.taken)}</td>
                        <td className="text-white">{fmt(a.score)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 font-body text-[11px] text-neutral-400">Pontos = dano + cura e escudo × 1,5 + dano recebido × 0,5 (só de quem terminou de pé). Marionetes e dano por turno contam para quem usou.</p>
              </div>
            )}
          </>
        )}
        <div className="mt-4 flex gap-2">
          {!history && <Link to="/player/ficha" onClick={onClose} className="flex-1 rounded-full bg-white py-2 text-center font-body text-sm font-semibold text-neutral-950">Voltar para a ficha</Link>}
          <button onClick={onClose} className="rounded-full border border-neutral-700 px-5 py-2 font-body text-sm text-neutral-300 hover:text-white">Fechar</button>
        </div>
      </div>
    </div>
  )
}
