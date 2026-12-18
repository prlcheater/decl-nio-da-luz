import { useState } from 'react'

export type Frase = { description: string; author: string }

/** Edição da frase de um setor e de quem a disse (só o mestre vê). */
export default function FraseForm({ frase, color, onSave, onDone }: { frase: Frase; color: string; onSave: (f: Frase) => Promise<string | null>; onDone: () => void }) {
  const [draft, setDraft] = useState(frase)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const field = 'w-full border border-neutral-700 bg-neutral-900 p-2 font-body text-sm text-neutral-200 outline-none focus:border-neutral-500'
  const save = async () => { setBusy(true); const e = await onSave(draft); setBusy(false); if (e) setErr(e); else onDone() }
  return (
    // Esc cancela só a edição, sem sair do mapa.
    <div className="mt-3 space-y-2" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone() } }}>
      <textarea autoFocus value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={5} aria-label="Frase do setor" placeholder="Frase do setor" className={field + ' resize-y'} />
      <input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} aria-label="Autor da frase" placeholder="Autor da frase" className={field} />
      {err && <p className="font-body text-xs text-red-400" role="alert">{err}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={onDone} className="px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white">Cancelar</button>
        <button onClick={save} disabled={busy} className="border px-3 py-1.5 font-mono text-[12px] uppercase tracking-widest text-white disabled:opacity-50" style={{ borderColor: color + '99' }}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </div>
  )
}
