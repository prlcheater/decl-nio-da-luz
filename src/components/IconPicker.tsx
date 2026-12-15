import { useState } from 'react'
import { ICON_GROUPS } from '@/lib/abilityIcons'
import { gradientId } from '@/lib/iconGradients'

/** Grade de ícones por grupo. O ícone escolhido ganha o gradiente do elemento. */
export default function IconPicker({ value, element, onChange }: { value: string | null; element: string | null; onChange: (id: string) => void }) {
  const [group, setGroup] = useState(() => Math.max(0, ICON_GROUPS.findIndex((g) => g.icons.some(([id]) => id === value))))
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap gap-1">
        {ICON_GROUPS.map((g, i) => (
          <button key={g.label} type="button" onClick={() => setGroup(i)} aria-pressed={group === i}
            className={'rounded-full border px-2.5 py-0.5 font-body text-[12px] ' + (group === i ? 'border-white bg-white text-neutral-950' : 'border-neutral-700 text-neutral-400 hover:text-white')}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
        {ICON_GROUPS[group].icons.map(([id, label, Icon]) => {
          const active = id === value
          return (
            <button key={id} type="button" title={label} aria-label={label} aria-pressed={active} onClick={() => onChange(id)}
              className={'flex aspect-square items-center justify-center rounded-lg border transition-colors ' + (active ? 'border-white bg-neutral-800' : 'border-neutral-800 bg-neutral-950 hover:border-neutral-500')}>
              <Icon size={22} style={active ? { fill: `url(#${gradientId(element)})` } : undefined} className={active ? '' : 'text-neutral-400'} aria-hidden />
            </button>
          )
        })}
      </div>
      <p className="mt-1 text-right font-body text-[10px] text-neutral-600">Ícones: game-icons.net (CC BY 3.0)</p>
    </div>
  )
}
