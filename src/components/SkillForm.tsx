import { useId, useState } from 'react'
import GlowCard from '@/components/GlowCard'
import { ITEM_TRAITS, type ItemTraitId } from '@/lib/items'
import { SKILL_TIERS, type SkillInput } from '@/lib/skills'

const fieldClass =
  'w-full rounded border border-neutral-700 bg-neutral-950/60 px-3 py-2 font-body text-sm text-neutral-200 outline-none transition-colors duration-300 focus:border-neutral-400'

/** Criar ou editar perícia. O tipo define o bônus (+1, +2 ou +3); com bônus, abre a escolha do traço. */
export default function SkillForm({ initial, onSave, onClose }: { initial?: SkillInput; onSave: (value: SkillInput) => Promise<void>; onClose: () => void }) {
  const uid = useId()
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [savedTrait, savedAmount] = Object.entries(initial?.buffs ?? {})[0] ?? ['', 0]
  const [amount, setAmount] = useState<number>(savedAmount)
  const [trait, setTrait] = useState(savedTrait as ItemTraitId | '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!name.trim()) { setError('Dê um nome para a perícia.'); return }
    if (amount && !trait) { setError('Escolha o traço que recebe o bônus.'); return }
    setBusy(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), description: description.trim(), buffs: amount && trait ? { [trait]: amount } : {} })
      onClose()
    } catch {
      setError('Não foi possível salvar a perícia.')
      setBusy(false)
    }
  }

  return (
    <GlowCard contentClassName="p-5">
      <div className="flex flex-col gap-3">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome da perícia" placeholder="Nome da perícia" className={fieldClass} />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Descrição" placeholder="Descrição" rows={3} className={fieldClass} />
        <div>
          <label htmlFor={`${uid}-tipo`} className="font-body text-xs text-neutral-400">Tipo</label>
          <select id={`${uid}-tipo`} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`mt-1 ${fieldClass}`}>
            <option value={0}>Narrativa (sem bônus)</option>
            {SKILL_TIERS.map((t) => <option key={t.amount} value={t.amount}>{t.label} (+{t.amount})</option>)}
          </select>
        </div>
        {amount > 0 && (
          <div>
            <label htmlFor={`${uid}-traco`} className="font-body text-xs text-neutral-400">Traço que recebe +{amount}</label>
            <select id={`${uid}-traco`} value={trait} onChange={(e) => setTrait(e.target.value as ItemTraitId | '')} className={`mt-1 ${fieldClass}`}>
              <option value="">Escolha o traço</option>
              {ITEM_TRAITS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
        )}
        {error && <p role="alert" className="font-body text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={submit} className="min-h-10 flex-1 rounded bg-white font-body text-sm font-semibold text-neutral-950 disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-10 rounded border border-neutral-700 px-3 font-body text-sm text-neutral-400 hover:text-white">Cancelar</button>
        </div>
      </div>
    </GlowCard>
  )
}
