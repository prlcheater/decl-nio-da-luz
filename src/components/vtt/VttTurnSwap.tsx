import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import HudCorners from '@/components/HudCorners'
import { supabase } from '@/lib/supabase'

// Troca de turno (3.1; 4.7: também fora da vez). Quem ainda não jogou na rodada
// pede para trocar com um aliado que também não jogou; ele aceita ou recusa num
// pop-up. O servidor (patch 37) valida tudo e troca os dois de lugar na fila.

export type SwapRow = {
  id: string
  round_number: number
  from_participant_id: string
  to_participant_id: string
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
}

/** Pedidos da rodada atual, ao vivo. `onResolved` avisa aceite/recusa uma vez por pedido. */
export function useTurnSwaps(battleId: string | null, round: number, onResolved: (s: SwapRow) => void) {
  const [swaps, setSwaps] = useState<SwapRow[]>([])
  const seen = useRef(new Map<string, string>())
  const cb = useRef(onResolved)
  cb.current = onResolved

  const load = useCallback(async () => {
    if (!battleId) { setSwaps([]); return }
    const { data } = await supabase.from('battle_turn_swaps')
      .select('id, round_number, from_participant_id, to_participant_id, status')
      .eq('battle_session_id', battleId).eq('round_number', round)
    const rows = (data as SwapRow[] | null) ?? []
    for (const s of rows) {
      const before = seen.current.get(s.id)
      if (before === 'pending' && s.status !== 'pending') cb.current(s)
      seen.current.set(s.id, s.status)
    }
    setSwaps(rows)
  }, [battleId, round])

  useEffect(() => {
    void load()
    if (!battleId) return
    const ch = supabase.channel('swaps:' + battleId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_turn_swaps', filter: 'battle_session_id=eq.' + battleId }, () => { void load() })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [battleId, load])

  return { swaps, reload: load }
}

type Ally = { id: string; name: string }

/** Pede a troca; devolve a mensagem de erro ou null. */
export async function requestSwap(battleId: string, fromId: string, targetId: string): Promise<string | null> {
  const { error } = await supabase.rpc('combat_swap_request', { p_battle_id: battleId, p_target: targetId, p_from: fromId })
  return error ? 'Troca não enviada: ' + error.message : null
}

/** Botão de trocar turno: escolhe o aliado e espera a resposta. */
export function SwapMenu({ battleId, fromId, allies, pending, nameOf, hud, onError }: {
  battleId: string
  fromId: string
  allies: Ally[]
  pending: SwapRow | null
  nameOf: (id: string) => string
  hud: string
  onError: (msg: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function ask(targetId: string) {
    setBusy(true)
    onError(null)
    const problem = await requestSwap(battleId, fromId, targetId)
    setBusy(false)
    setOpen(false)
    if (problem) onError(problem)
  }
  async function cancel() {
    if (!pending) return
    setBusy(true)
    await supabase.rpc('combat_swap_answer', { p_swap_id: pending.id, p_accept: false })
    setBusy(false)
  }

  if (pending) {
    return (
      <div className={'pointer-events-auto relative flex items-center gap-2 border border-white/10 px-3 py-2 ' + hud}>
        <HudCorners color="rgba(255,255,255,0.45)" />
        <span className="font-body text-xs text-neutral-300">Aguardando <span className="text-white">{nameOf(pending.to_participant_id)}</span>…</span>
        <button onClick={cancel} disabled={busy} className="font-body text-xs text-neutral-500 hover:text-white">Cancelar</button>
      </div>
    )
  }
  return (
    <div className="pointer-events-auto relative flex flex-col items-end gap-1">
      {open && allies.length > 0 && (
        <div className={'relative flex min-w-40 flex-col border border-white/10 p-1.5 ' + hud}>
          <HudCorners color="rgba(255,255,255,0.45)" />
          <p className="px-2 pb-1 font-body text-[11px] uppercase tracking-[0.2em] text-neutral-500">Trocar turno com</p>
          {allies.map((a) => (
            <button key={a.id} onClick={() => ask(a.id)} disabled={busy} className="px-2 py-1.5 text-left font-body text-xs text-neutral-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50">
              {a.name}
            </button>
          ))}
        </div>
      )}
      <button onClick={() => setOpen((v) => !v)} disabled={!allies.length} aria-expanded={open && allies.length > 0} title={allies.length ? 'Trocar turno' : 'Ninguém disponível para trocar de turno agora'} aria-label="Trocar turno"
        className={'disabled:opacity-40 flex h-11 w-11 items-center justify-center rounded-full border transition-colors short:h-9 short:w-9 ' + hud + ' ' + (open ? 'border-violet-400 text-white' : 'border-neutral-700 text-neutral-300 hover:text-white')}>
        <ArrowLeftRight size={18} />
      </button>
    </div>
  )
}

/** Pop-up de quem recebe o pedido. */
export function SwapPrompt({ swap, fromName, onError }: { swap: SwapRow; fromName: string; onError: (msg: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  async function answer(accept: boolean) {
    setBusy(true)
    const { data, error } = await supabase.rpc('combat_swap_answer', { p_swap_id: swap.id, p_accept: accept })
    setBusy(false)
    if (error) onError(error.message)
    else if ((data as { status?: string } | null)?.status === 'expired') onError('A troca não vale mais: alguém já jogou.')
  }
  return (
    <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-black/40" role="dialog" aria-modal="true" aria-label="Pedido de troca de turno">
      <div className="vtt-summary pointer-events-auto relative w-[min(22rem,90vw)] border border-white/10 bg-black/80 px-5 py-4 text-center">
        <HudCorners color="rgba(255,255,255,0.55)" />
        <ArrowLeftRight size={20} className="mx-auto text-violet-300" />
        <p className="mt-2 font-body text-sm text-neutral-200">
          <span className="font-semibold text-white">{fromName}</span> quer trocar de turno com você.
        </p>
        <p className="mt-1 font-body text-[11px] text-neutral-500">Se aceitar, você joga agora e {fromName} joga na sua vez.</p>
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={() => answer(false)} disabled={busy} className="rounded-[3px] border border-neutral-700 px-5 py-2 font-body text-xs text-neutral-300 transition-colors hover:text-white disabled:opacity-50">Não</button>
          <button onClick={() => answer(true)} disabled={busy} className="rounded-[3px] bg-white px-5 py-2 font-body text-xs font-semibold text-neutral-950 transition-transform active:scale-95 disabled:opacity-50">Sim, trocar</button>
        </div>
      </div>
    </div>
  )
}
