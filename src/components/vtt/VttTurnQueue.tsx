import { memo } from 'react'
import { X } from 'lucide-react'

export type QueueEntry = {
  id: string
  name: string
  portraitUrl: string | null
  side: 'aliado' | 'inimigo'
  down: boolean
  mine: boolean
}

/** 5.11: quem reagiu nesta vez, na ordem do clique (o da esquerda age primeiro). */
export type QueueReactor = { id: string; name: string; portraitUrl: string | null; head: boolean; acting: boolean }

type Item = { kind: 'unit'; entry: QueueEntry; key: string; current: boolean } | { kind: 'round'; round: number; key: string }

const AHEAD = 7

/**
 * Fila de ação (inspirada no Star Rail): quem age agora em cima e maior, depois os
 * próximos. A ordem é um ciclo fixo pela iniciativa; o marcador "R n" mostra onde
 * começa a próxima rodada.
 */
export const VttTurnQueue = memo(function VttTurnQueue({ order, turnIndex, round, onPick, reactors = [], onEndReactor }: {
  order: QueueEntry[]
  turnIndex: number
  round: number
  onPick: (participantId: string) => void
  reactors?: QueueReactor[]
  /** Só o mestre: encerra a reação de alguém. */
  onEndReactor?: (participantId: string) => void
}) {
  if (!order.length) return null
  const items: Item[] = []
  const count = Math.min(AHEAD, order.length + 1)
  for (let step = 0; step < count; step++) {
    const index = turnIndex + step
    if (step > 0 && index % order.length === 0) items.push({ kind: 'round', round: round + Math.floor(index / order.length), key: 'r' + index })
    const entry = order[index % order.length]
    items.push({ kind: 'unit', entry, key: entry.id + ':' + index, current: step === 0 })
  }

  return (
    <nav aria-label="Ordem dos turnos" className="pointer-events-auto flex flex-col items-start gap-1.5 short:gap-1">
      <p className="rounded-full bg-neutral-950/80 px-2 py-0.5 font-body text-[11px] uppercase tracking-[0.18em] text-neutral-400">
        Rodada <span className="text-white">{round}</span>
      </p>
      <ol key={round + ':' + turnIndex} className="vtt-queue flex flex-col items-start gap-1.5 short:gap-1">
        {items.map((item) => item.kind === 'round' ? (
          <li key={item.key} className="ml-1 font-body text-[11px] uppercase tracking-widest text-neutral-500">R{item.round}</li>
        ) : (
          <li key={item.key} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPick(item.entry.id)}
              title={item.entry.name}
              aria-current={item.current ? 'step' : undefined}
              className={'vtt-round group flex items-center gap-2 rounded-full transition-opacity ' + (item.entry.down ? 'opacity-35' : '')}
            >
              <span
                className={'block overflow-hidden rounded-full border-2 bg-neutral-900 ' +
                  (item.current
                    ? 'vtt-queue-current h-12 w-12 border-violet-400 short:h-10 short:w-10'
                    : 'h-8 w-8 short:h-7 short:w-7 ' + (item.entry.side === 'inimigo' ? 'border-red-500/70' : item.entry.mine ? 'border-sky-300' : 'border-sky-600/70'))}
              >
                {item.entry.portraitUrl
                  ? <img src={item.entry.portraitUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  : <span className="flex h-full w-full items-center justify-center font-body text-[11px] text-neutral-400">{item.entry.name.slice(0, 2).toUpperCase()}</span>}
              </span>
              {item.current && reactors.length > 0 && <span className="sr-only">Reagindo: {reactors.map((r) => r.name).join(', ')}</span>}
              {item.current && reactors.length === 0 && (
                <span className="rounded-md bg-neutral-950/80 px-1.5 py-0.5 text-left font-body text-xs leading-tight text-neutral-100 short:hidden">
                  {item.entry.name}
                  <span className="block text-[11px] uppercase tracking-wide text-violet-300">{item.entry.mine ? 'sua vez' : 'agindo'}</span>
                </span>
              )}
            </button>
            {item.current && reactors.length > 0 && (
              <ol aria-label="Fila de reação" className="flex items-center gap-1.5">
                {reactors.map((r, i) => (
                  <li key={r.id} className="relative">
                    <button type="button" onClick={() => onPick(r.id)} aria-pressed={r.acting}
                      title={(i + 1) + 'º a reagir · ' + r.name + (r.head ? ' (agindo agora)' : '')}
                      className={'vtt-round block h-10 w-10 overflow-hidden rounded-full border-2 bg-neutral-900 short:h-8 short:w-8 ' +
                        (r.head ? 'border-amber-300 shadow-[0_0_12px_rgba(252,211,77,0.55)]' : 'border-amber-400/60') + (r.acting ? ' ring-2 ring-white/80 ring-offset-1 ring-offset-neutral-950' : '')}>
                      {r.portraitUrl
                        ? <img src={r.portraitUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        : <span className="flex h-full w-full items-center justify-center font-body text-[11px] text-neutral-300">{r.name.slice(0, 2).toUpperCase()}</span>}
                    </button>
                    {onEndReactor && (
                      <button type="button" onClick={() => onEndReactor(r.id)} aria-label={'Encerrar a reação de ' + r.name} title={'Encerrar a reação de ' + r.name}
                        className="vtt-round absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-neutral-700 bg-neutral-950 text-neutral-300 transition-colors hover:border-red-400 hover:text-white">
                        <X size={11} strokeWidth={2.5} />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
})
