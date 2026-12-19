import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import { elementInfo } from '@/components/vtt/VttFx'
import { ownColors } from '@/lib/sheetColors'

// 3.3: Lores do Verso. As lores das fichas dos jogadores num carrossel (só
// transform/opacity animam); tocar no card do centro abre a história inteira.
// Selo dourado "Atualizado" quando um colega mexeu na lore hoje.

type Lore = {
  id: string
  name: string
  title: string | null
  portrait_url: string | null
  element: string | null
  lore: string | null
  lore_updated_at: string | null
  mine: boolean
}

const AUTO_MS = 5000
const isToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString()
// 3.5: quem abriu a lore não vê mais o selo (até ela mudar de novo). Guardado no aparelho.
const SEEN_KEY = 'lores-vistas'
const readSeen = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') } catch { return {} } }
const markSeen = (l: Lore) => { const m = readSeen(); m[l.id] = l.lore_updated_at ?? ''; try { localStorage.setItem(SEEN_KEY, JSON.stringify(m)) } catch { /* sem armazenamento */ } }
const isFresh = (l: Lore) => isToday(l.lore_updated_at) && !l.mine && readSeen()[l.id] !== (l.lore_updated_at ?? '')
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

function LoreCard({ lore, active, onClick }: { lore: Lore; active: boolean; onClick: () => void }) {
  const info = elementInfo(lore.element)
  const [a, b] = ownColors(lore.name) ?? info.colors
  const Icon = info.icon
  const style: CSSProperties & Record<'--glow', string> = {
    '--glow': a,
    background: `linear-gradient(#101012, #101012) padding-box, linear-gradient(135deg, ${a}, ${b}) border-box`,
    borderColor: 'transparent',
  }
  return (
    <button type="button" onClick={onClick} aria-label={active ? 'Ler a história de ' + lore.name : 'Ver ' + lore.name}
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

export default function LoresDoVerso() {
  const [lores, setLores] = useState<Lore[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState<Lore | null>(null)
  const [paused, setPaused] = useState(false)
  const drag = useRef<number | null>(null)
  const swiped = useRef(false)

  useEffect(() => {
    supabase.rpc('verse_lores').then(({ data, error: err }) => {
      if (err) { setError('Não foi possível carregar as lores.'); setLores([]); return }
      setLores((data as Lore[] | null) ?? [])
    })
  }, [])

  const n = lores?.length ?? 0
  const go = useCallback((d: number) => { if (n) setIndex((i) => (i + d + n) % n) }, [n])

  // Gira sozinho; para com o mouse em cima, com a história aberta ou com movimento reduzido.
  useEffect(() => {
    if (n < 2 || paused || open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => go(1), AUTO_MS)
    return () => clearInterval(t)
  }, [n, paused, open, go])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, open])

  const updatedToday = (lores ?? []).filter(isFresh).length

  return (
    <div className="character-sheet mx-auto max-w-5xl overflow-hidden px-6 py-16">
      <Link to="/player" className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
        <ArrowLeft size={14} /> Voltar
      </Link>
      <Reveal trigger="mount">
        <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Arquivo da Última Cidade</p>
        <h1 className="font-title text-3xl font-bold text-white">Lores do Verso</h1>
        <p className="mt-1 font-body text-sm text-neutral-500">
          As histórias dos elementalistas da mesa.
          {updatedToday > 0 && <span className="text-amber-300"> {updatedToday} {updatedToday === 1 ? 'história atualizada' : 'histórias atualizadas'} hoje.</span>}
        </p>
      </Reveal>

      {lores === null && <p className="mt-16 text-center font-body text-sm text-neutral-500">Carregando…</p>}
      {error && <p className="mt-16 text-center font-body text-sm text-red-300">{error}</p>}
      {lores && !error && n === 0 && <p className="mt-16 text-center font-body text-sm text-neutral-500">Nenhum elementalista ainda.</p>}

      {n > 0 && (
        <div className="relative mt-10"
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
          onPointerDown={(e) => { drag.current = e.clientX }}
          onPointerUp={(e) => {
            if (drag.current === null) return
            const dx = e.clientX - drag.current
            drag.current = null
            if (Math.abs(dx) > 40) { swiped.current = true; go(dx < 0 ? 1 : -1) }
          }}>
          <div className="lore-stage carousel-fade relative mx-auto h-[25rem] w-full" style={{ perspective: '1200px' }}>
            {lores!.map((l, i) => {
              let off = i - index
              if (off > n / 2) off -= n
              if (off < -n / 2) off += n
              const abs = Math.abs(off)
              const style: CSSProperties = {
                transform: `translateX(-50%) translateX(${off * 68}%) scale(${1 - Math.min(abs, 3) * 0.14}) rotateY(${off * -16}deg)`,
                opacity: abs > 2 ? 0 : 1 - abs * 0.3,
                zIndex: 10 - abs,
                pointerEvents: abs > 2 ? 'none' : 'auto',
                filter: abs ? 'saturate(0.6) brightness(0.8)' : undefined,
              }
              return (
                <div key={l.id} className="lore-slot absolute left-1/2 top-0 h-full w-[16.5rem]" style={style} aria-hidden={abs > 2}>
                  <LoreCard lore={l} active={abs === 0} onClick={() => { if (swiped.current) { swiped.current = false; return } if (abs === 0) { markSeen(l); setOpen(l) } else go(off) }} />
                </div>
              )
            })}
          </div>

          {n > 1 && (
            <div className="mt-6 flex items-center justify-center gap-4">
              <button onClick={() => go(-1)} aria-label="Anterior" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronLeft size={16} /></button>
              <div className="flex">
                {lores!.map((l, i) => (
                  <button key={l.id} onClick={() => setIndex(i)} aria-label={'Ir para ' + l.name} className="group flex items-center justify-center">
                    <span className={'block h-1.5 rounded-full transition-all duration-300 ' + (i === index ? 'w-6 bg-white' : 'w-1.5 bg-neutral-600 group-hover:bg-neutral-400')} />
                  </button>
                ))}
              </div>
              <button onClick={() => go(1)} aria-label="Próxima" className="rounded-full border border-neutral-700 p-2 text-neutral-400 transition-colors hover:text-white"><ChevronRight size={16} /></button>
            </div>
          )}
        </div>
      )}

      {open && <LoreModal lore={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
