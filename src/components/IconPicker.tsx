import { useEffect, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { ICON_GROUPS, type IconEntry } from '@/lib/abilityIcons'
import { gradientId } from '@/lib/iconGradients'

const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
type Grupo = { label: string; icons: IconEntry[] }

/** Junta os grupos da lista principal com os do pacote extra (mesmo nome = mesmo grupo). */
function juntar(extra: Grupo[]): Grupo[] {
  const out = ICON_GROUPS.map((g) => ({ label: g.label, icons: [...g.icons, ...(extra.find((e) => e.label === g.label)?.icons ?? [])] }))
  const fim = out.findIndex((g) => g.label === 'Equipamento')
  out.splice(fim < 0 ? out.length : fim, 0, ...extra.filter((e) => !ICON_GROUPS.some((g) => g.label === e.label)))
  return out
}

/** Grade de ícones por grupo, com busca em português ou inglês. O escolhido ganha o gradiente do elemento. */
export default function IconPicker({ value, element, onChange }: { value: string | null; element: string | null; onChange: (id: string) => void }) {
  const [grupos, setGrupos] = useState<Grupo[]>(ICON_GROUPS)
  const [group, setGroup] = useState(0)
  const [busca, setBusca] = useState('')
  useEffect(() => {
    let vivo = true
    void import('@/lib/abilityIconsExtra').then((m) => { if (vivo) setGrupos(juntar(m.EXTRA_GROUPS)) })
    return () => { vivo = false }
  }, [])
  // Abre no grupo do ícone já escolhido (quando o extra carrega, ele pode estar lá).
  useEffect(() => { const i = grupos.findIndex((g) => g.icons.some(([id]) => id === value)); if (i >= 0) setGroup(i) }, [grupos]) // eslint-disable-line react-hooks/exhaustive-deps
  const todos = useMemo(() => grupos.flatMap((g) => g.icons.map(([id, label, Icon, en]) => ({ id, label, Icon, texto: normal(`${label} ${id.replace(/-/g, ' ')} ${en} ${g.label}`) }))), [grupos])
  const lista = useMemo(() => {
    const palavras = normal(busca).split(/\s+/).filter(Boolean)
    if (!palavras.length) return (grupos[group] ?? grupos[0]).icons.map(([id, label, Icon]) => ({ id, label, Icon }))
    return todos.filter((i) => palavras.every((p) => i.texto.includes(p)))
  }, [busca, group, grupos, todos])
  return (
    <div className="min-w-0">
      <label className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 focus-within:border-neutral-400">
        <Search size={14} className="shrink-0 text-neutral-500" aria-hidden />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar ícone (ex.: portal, fogo, laser, marionete)" aria-label="Buscar ícone"
          className="min-w-0 flex-1 bg-transparent py-1.5 font-body text-[13px] text-white outline-none placeholder:text-neutral-500" />
        {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar busca" className="text-neutral-500 hover:text-white"><X size={14} /></button>}
      </label>
      {!busca && (
        <div className="mt-2 flex flex-wrap gap-1">
          {grupos.map((g, i) => (
            <button key={g.label} type="button" onClick={() => setGroup(i)} aria-pressed={group === i}
              className={'rounded-full border px-2.5 py-0.5 font-body text-[12px] ' + (group === i ? 'border-white bg-white text-neutral-950' : 'border-neutral-700 text-neutral-400 hover:text-white')}>
              {g.label}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 grid max-h-64 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 overflow-y-auto">
        {lista.map(({ id, label, Icon }) => {
          const active = id === value
          return (
            <button key={id} type="button" title={label} aria-label={label} aria-pressed={active} onClick={() => onChange(id)}
              className={'flex aspect-square items-center justify-center rounded-lg border transition-colors ' + (active ? 'border-white bg-neutral-800' : 'border-neutral-800 bg-neutral-950 hover:border-neutral-500')}>
              <Icon size={22} style={active ? { fill: `url(#${gradientId(element)})` } : undefined} className={active ? '' : 'text-neutral-400'} aria-hidden />
            </button>
          )
        })}
      </div>
      {busca && !lista.length && <p className="mt-2 font-body text-[13px] text-neutral-400">Nenhum ícone com esse nome. Tente outra palavra, em português ou inglês.</p>}
      <p className="mt-1 text-right font-body text-[12px] text-neutral-500">Ícones: game-icons.net (CC BY 3.0)</p>
    </div>
  )
}
