import { useEffect, useState } from 'react'
import { ShieldHalf } from 'lucide-react'
import GlowCard from '@/components/GlowCard'
import { ELEMENTS } from '@/lib/gameData'
import { FRAQUEZA_SUGERIDA, SHIELD_ELEMENTS, SHIELD_GRAY, SHIELD_TIPO_LABEL, clampShield, shieldConfig, shieldGradient, shieldSugerido, type ShieldConfig, type ShieldTipo } from '@/lib/shield'

const TIPOS: ShieldTipo[] = ['nenhum', 'elemental', 'fisico']
const select = 'w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 font-body text-sm text-neutral-100 outline-none transition-colors focus:border-violet-500'

/** 5.11: escudo na ficha do inimigo. Cada mudança grava uma combinação inteira e coerente. */
export default function ShieldEditor({ value, hpMax, onSave }: { value: ShieldConfig; hpMax: number; onSave: (c: ShieldConfig) => void }) {
  const [draft, setDraft] = useState(String(value.shield_max || ''))
  useEffect(() => setDraft(String(value.shield_max || '')), [value.shield_max])
  const tipo = value.shield_tipo ?? 'nenhum'
  const [c1, c2] = shieldGradient(tipo, value.shield_elemento)
  const save = (patch: Partial<ShieldConfig>) => onSave(shieldConfig(tipo, hpMax, { ...value, ...patch }))
  const commitMax = () => {
    const n = clampShield(Number(draft), hpMax)
    setDraft(String(n))
    if (n !== value.shield_max) save({ shield_max: n })
  }
  const el = ELEMENTS.find((e) => e.name === value.shield_elemento)
  const fraq = ELEMENTS.find((e) => e.name === value.shield_fraqueza)

  return (
    <GlowCard contentClassName="p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <ShieldHalf size={22} strokeWidth={1.6} style={{ color: tipo === 'nenhum' ? '#737373' : c1 }} aria-hidden />
        <h2 className="font-title text-xl font-semibold text-neutral-100">Escudo</h2>
        <div role="radiogroup" aria-label="Tipo de escudo" className="ml-auto flex rounded-full border border-neutral-800 p-0.5">
          {TIPOS.map((t) => (
            <button key={t} role="radio" aria-checked={tipo === t} onClick={() => tipo !== t && onSave(shieldConfig(t, hpMax, value))}
              className={'min-h-9 rounded-full px-3.5 font-body text-sm transition-colors ' + (tipo === t ? 'bg-white text-neutral-950' : 'text-neutral-400 hover:text-white')}>
              {t === 'nenhum' ? 'Nenhum' : SHIELD_TIPO_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      {tipo === 'nenhum' ? (
        <p className="mt-3 font-body text-sm text-neutral-500">Sem escudo: o dano vai direto para a vida.</p>
      ) : (
        <>
          <div className={'mt-4 grid gap-3 ' + (tipo === 'elemental' ? 'sm:grid-cols-3' : 'sm:grid-cols-1 sm:max-w-xs')}>
            {tipo === 'elemental' && (
              <>
                <label className="block">
                  <span className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Elemento do escudo</span>
                  <select value={value.shield_elemento ?? ''} className={select}
                    onChange={(e) => {
                      const novo = e.target.value
                      // A fraqueza não pode ser o próprio elemento: se bater, vai a sugerida.
                      save({ shield_elemento: novo, shield_fraqueza: value.shield_fraqueza === novo ? FRAQUEZA_SUGERIDA[novo] : value.shield_fraqueza })
                    }}>
                    {SHIELD_ELEMENTS.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Quebra mais rápido com</span>
                  <select value={value.shield_fraqueza ?? ''} className={select} onChange={(e) => save({ shield_fraqueza: e.target.value })}>
                    {SHIELD_ELEMENTS.filter((n) => n !== value.shield_elemento).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </>
            )}
            <label className="block">
              <span className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Pontos de escudo</span>
              <input type="number" inputMode="numeric" min={1} max={hpMax * 3} value={draft} className={select + ' tabular-nums'}
                onChange={(e) => setDraft(e.target.value)} onBlur={commitMax} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
              <span className="mt-1 block font-body text-xs text-neutral-500">
                Sugestão: {shieldSugerido(hpMax)} (30% da vida). Até {hpMax * 3}.
              </span>
            </label>
          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-neutral-900" aria-hidden>
            <div className="h-full w-full rounded-full" style={{ background: `linear-gradient(90deg, ${c1}, ${c2})` }} />
          </div>
          <ul className="mt-3 space-y-1 font-body text-sm text-neutral-400">
            {tipo === 'elemental' ? (
              <>
                <li><span style={{ color: fraq?.gradient?.[0] }}>{value.shield_fraqueza}</span> tira o dobro do escudo.</li>
                <li><span style={{ color: el?.gradient?.[0] }}>{value.shield_elemento}</span> não faz nada; o ataque básico e os outros elementos fazem o dano normal.</li>
              </>
            ) : (
              <li><span style={{ color: SHIELD_GRAY[0] }}>Energia:</span> todo golpe tira 75% do dano no escudo, de qualquer elemento.</li>
            )}
            <li>Enquanto houver escudo, a vida fica protegida. O que sobra do golpe que quebra passa para a vida.</li>
          </ul>
        </>
      )}
    </GlowCard>
  )
}
