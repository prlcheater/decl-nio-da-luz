import { useEffect, useState, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import Carrossel from '@/components/Carrossel'
import HudCorners from '@/components/HudCorners'
import { elementInfo } from '@/components/vtt/VttFx'
import { ownColors } from '@/lib/sheetColors'

// Crônicas do Códice (antigas Lores do Verso): as lores das fichas dos jogadores.
// Selo dourado "Atualizado" quando um colega mexeu na lore hoje.

export type Lore = {
  id: string
  name: string
  title: string | null
  portrait_url: string | null
  element: string | null
  lore: string | null
  lore_updated_at: string | null
  mine: boolean
}

const isToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString()
// 3.5: quem abriu a lore não vê mais o selo (até ela mudar de novo). Guardado no aparelho.
const SEEN_KEY = 'lores-vistas'
const readSeen = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') } catch { return {} } }
const markSeen = (l: Lore) => { const m = readSeen(); m[l.id] = l.lore_updated_at ?? ''; try { localStorage.setItem(SEEN_KEY, JSON.stringify(m)) } catch { /* sem armazenamento */ } }
export const isFresh = (l: Lore) => isToday(l.lore_updated_at) && !l.mine && readSeen()[l.id] !== (l.lore_updated_at ?? '')
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

function Portrait({ lore, size }: { lore: Lore; size: number }) {
  const [a, b] = ownColors(lore.name) ?? elementInfo(lore.element).colors
  return (
    <span className="relative block shrink-0 rounded-full p-[2px]" style={{ width: size, height: size, background: `linear-gradient(135deg, ${a}, ${b})` }}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-neutral-950 font-title font-bold text-neutral-300">
        {lore.portrait_url
          ? <img src={lore.portrait_url} alt="" loading="lazy" className="h-full w-full object-cover" />
          : <span style={{ fontSize: size / 3 }}>{initials(lore.name)}</span>}
      </span>
    </span>
  )
}

function UpdatedBadge() {
  return (
    <span className="lore-new absolute -right-2 -top-2 z-10 rounded-[3px] border border-amber-300/80 bg-amber-400 px-2 py-0.5 font-mono text-[12px] font-bold uppercase tracking-widest text-neutral-950">
      Atualizado
    </span>
  )
}

function LoreCard({ lore, active }: { lore: Lore; active: boolean }) {
  const info = elementInfo(lore.element)
  const [a, b] = ownColors(lore.name) ?? info.colors
  const Icon = info.icon
  const style: CSSProperties & Record<'--glow', string> = {
    '--glow': a,
    background: `linear-gradient(#101012, #101012) padding-box, linear-gradient(135deg, ${a}, ${b}) border-box`,
    borderColor: 'transparent',
  }
  return (
    <button type="button" aria-label={active ? 'Ler a história de ' + lore.name : 'Ver ' + lore.name}
      className="glow-card relative flex h-full w-full flex-col items-center rounded-[4px] border px-5 pb-5 pt-7 text-center" style={style}>
      <HudCorners color={a} />
      {isFresh(lore) && <UpdatedBadge />}
      <Portrait lore={lore} size={84} />
      <p className="mt-3 font-title text-lg font-bold text-white">{lore.name}</p>
      {lore.title && <p className="font-body text-[12px] text-neutral-500">{lore.title}</p>}
      <p className="mt-1 flex items-center gap-1 font-mono text-[12px] uppercase tracking-[0.25em]" style={{ color: a }}>
        {Icon && <Icon size={12} />} {info.name || 'Sem elemento'}
      </p>
      <p className="mt-3 line-clamp-5 font-body text-xs leading-relaxed text-neutral-400">
        {lore.lore?.trim() || 'Esta história ainda não foi escrita.'}
      </p>
      {lore.mine && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest text-neutral-400">Sua lore</span>}
      {active && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest" style={{ color: a }}>Toque para ler</span>}
    </button>
  )
}

function LoreModal({ lore, onClose }: { lore: Lore; onClose: () => void }) {
  const info = elementInfo(lore.element)
  const [a, b] = ownColors(lore.name) ?? info.colors
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={'História de ' + lore.name} onClick={onClose}>
      <div className="lore-open relative flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-[4px] border"
        style={{ background: `linear-gradient(#0c0c0e, #0c0c0e) padding-box, linear-gradient(135deg, ${a}, ${b}) border-box`, borderColor: 'transparent' }}
        onClick={(e) => e.stopPropagation()}>
        <HudCorners color={a} />
        <div className="flex items-center gap-4 border-b border-white/5 px-6 py-5">
          <Portrait lore={lore} size={64} />
          <div className="min-w-0 flex-1">
            <p className="font-title text-2xl font-bold text-white">{lore.name}</p>
            <p className="font-mono text-[12px] uppercase tracking-[0.25em]" style={{ color: a }}>{info.name || 'Sem elemento'}{lore.title ? ' · ' + lore.title : ''}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="text-neutral-500 hover:text-white"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-6 py-5">
          <p className="whitespace-pre-line font-body text-sm leading-relaxed text-neutral-300">{lore.lore?.trim() || 'Esta história ainda não foi escrita.'}</p>
          {lore.lore_updated_at && (
            <p className="mt-6 font-mono text-[12px] uppercase tracking-widest text-neutral-400">
              Atualizada em {new Date(lore.lore_updated_at).toLocaleDateString('pt-BR')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Crônicas: as histórias dos elementalistas da mesa (as lores das fichas). */
export default function Cronicas({ lores }: { lores: Lore[] }) {
  const [open, setOpen] = useState<Lore | null>(null)
  if (!lores.length) return <p className="mt-16 text-center font-body text-sm text-neutral-500">Nenhum elementalista ainda.</p>
  return (
    <>
      <Carrossel itens={lores} chave={(l) => l.id} nome={(l) => l.name} girar pausado={!!open}
        card={(l, ativo) => <LoreCard lore={l} active={ativo} />}
        aoAbrir={(l) => { markSeen(l); setOpen(l) }} />
      {open && <LoreModal lore={open} onClose={() => setOpen(null)} />}
    </>
  )
}
