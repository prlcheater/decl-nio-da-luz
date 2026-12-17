import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Clapperboard, EyeOff, Play, Radio, Trash2, X } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import { parseYouTubeId, sendCinema, thumbUrl, type Cinematic, type CinemaInvite } from '@/lib/cinema'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import YouTubePlayer from '@/components/cinema/YouTubePlayer'
import { LiveDirector } from '@/components/cinema/LiveSession'
import { CINEMA_JOIN_EVENT } from '@/components/cinema/CinemaHost'

const inputClass =
  'w-full rounded-[3px] border border-neutral-700 bg-neutral-900 px-3 py-2.5 font-body text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-violet-300 focus:outline-none'

const STATUS_LABEL: Record<Cinematic['status'], { text: string; cls: string }> = {
  oculta: { text: 'Oculta', cls: 'border-neutral-600 text-neutral-300' },
  ao_vivo: { text: 'Ao vivo', cls: 'border-red-400/70 text-red-300' },
  revelada: { text: 'Revelada', cls: 'border-violet-400/60 text-violet-200' },
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '')

function NewCinematic({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState('')
  const [link, setLink] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const id = parseYouTubeId(link)
    if (!id) { setError('Link do YouTube inválido. Cole o endereço do vídeo (ex.: https://youtu.be/…).'); return }
    if (!title.trim()) { setError('Dê um título para a cinemática.'); return }
    setSaving(true); setError(null)
    const { error: err } = await supabase.from('cinematics').insert({ title: title.trim(), youtube_id: id })
    setSaving(false)
    if (err) { setError('Não foi possível salvar: ' + err.message); return }
    setTitle(''); setLink(''); onCreated()
  }

  return (
    <form onSubmit={submit} className="relative border border-neutral-800 bg-neutral-900/90 p-4">
      <HudCorners color="#c4b5fd" />
      <p className="font-title font-semibold text-white">Nova cinemática</p>
      <p className="mt-0.5 font-body text-xs text-neutral-400">Suba no YouTube como “Não listado” e cole o link. Ela fica oculta até você revelar.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.4fr_auto]">
        <input className={inputClass} placeholder="Título" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Título" />
        <input className={inputClass} placeholder="https://youtu.be/…" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link do YouTube" />
        <button type="submit" disabled={saving} className="min-h-[44px] rounded-[3px] bg-white px-5 font-body text-sm font-semibold text-neutral-950 disabled:opacity-50">
          {saving ? 'Salvando…' : 'Adicionar'}
        </button>
      </div>
      {error && <p className="mt-2 font-body text-sm text-red-300">{error}</p>}
    </form>
  )
}

function Card({ c, isMestre, onReveal, onResume, onWatch, onJoin, onDelete }: {
  c: Cinematic
  isMestre: boolean
  onReveal: () => void
  onResume: () => void
  onWatch: () => void
  onJoin: () => void
  onDelete: () => void
}) {
  const st = STATUS_LABEL[c.status]
  const hidden = c.status === 'oculta'
  return (
    <div className="group relative flex flex-col border border-neutral-800 bg-neutral-900/90">
      <HudCorners color={c.status === 'ao_vivo' ? '#f87171' : '#c4b5fd'} />
      <div className="relative aspect-video overflow-hidden bg-black">
        <img src={thumbUrl(c.youtube_id)} alt="" loading="lazy"
          className={'h-full w-full object-cover transition-opacity duration-300 ' + (hidden ? 'opacity-30 blur-[2px]' : 'opacity-90 group-hover:opacity-100')} />
        {hidden && <EyeOff size={28} className="absolute inset-0 m-auto text-neutral-300" aria-hidden />}
        <span className={'absolute left-2 top-2 flex items-center gap-1.5 rounded-[3px] border bg-neutral-950/85 px-2 py-0.5 font-mono text-[12px] uppercase tracking-wider ' + st.cls}>
          {c.status === 'ao_vivo' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" aria-hidden />}
          {st.text}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate font-title font-semibold text-white">{c.title}</p>
          <p className="font-body text-xs text-neutral-400">{c.revealed_at ? 'Revelada em ' + fmtDate(c.revealed_at) : 'Ainda não revelada'}</p>
        </div>
        <div className="mt-auto flex items-center gap-2">
          {isMestre && c.status === 'oculta' && (
            <button onClick={onReveal} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[3px] bg-white px-4 font-body text-sm font-semibold text-neutral-950">
              <Radio size={16} /> Revelar
            </button>
          )}
          {c.status === 'ao_vivo' && (
            <button onClick={isMestre ? onResume : onJoin} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[3px] border border-red-400/70 bg-red-500/15 px-4 font-body text-sm font-semibold text-red-100 hover:bg-red-500/25">
              <Radio size={16} /> {isMestre ? 'Voltar à sessão' : 'Entrar ao vivo'}
            </button>
          )}
          {c.status === 'revelada' && (
            <button onClick={onWatch} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[3px] border border-neutral-700 px-4 font-body text-sm text-neutral-100 hover:border-violet-300">
              <Play size={16} /> Assistir
            </button>
          )}
          {isMestre && (
            <button onClick={onDelete} aria-label={'Excluir ' + c.title} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[3px] border border-neutral-800 text-neutral-400 hover:border-red-400/60 hover:text-red-300">
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function Rewatch({ c, onClose }: { c: Cinematic; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[120] flex flex-col bg-neutral-950/95 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={c.title}>
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 pb-3">
        <p className="truncate font-title text-lg font-bold text-white sm:text-xl">{c.title}</p>
        <button onClick={onClose} className="flex min-h-[44px] items-center gap-1.5 px-2 font-body text-sm text-neutral-300 hover:text-white">
          <X size={18} /> Fechar
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center">
        <div className="relative border border-violet-400/40">
          <HudCorners color="#c4b5fd" />
          <YouTubePlayer videoId={c.youtube_id} autoplay />
        </div>
      </div>
    </div>
  )
}

// 3.4: Cinemáticas. O mestre cadastra (oculta), revela ao vivo e encerra; daí
// ela fica salva aqui para todos reassistirem.
export default function Cinematicas() {
  const { isMestre } = useAuth()
  const [items, setItems] = useState<Cinematic[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [directing, setDirecting] = useState<CinemaInvite | null>(null)
  const [watching, setWatching] = useState<Cinematic | null>(null)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('cinematics').select('*')
      .order('revealed_at', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false })
    if (err) { setError(err.message.includes('cinematics') ? 'Falta aplicar o patch 29 (cinemáticas) no Supabase.' : err.message); setItems([]); return }
    setError(null)
    setItems((data ?? []) as Cinematic[])
  }, [])

  useEffect(() => {
    void load()
    const ch = supabase.channel('cinematics-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cinematics' }, () => { void load() })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [load])

  const reveal = async (c: Cinematic) => {
    const { error: err } = await supabase.from('cinematics')
      .update({ status: 'ao_vivo', revealed_at: new Date().toISOString() }).eq('id', c.id)
    if (err) { setError(err.message); return }
    const inv: CinemaInvite = { id: c.id, title: c.title, youtube_id: c.youtube_id }
    void sendCinema('invite', inv)
    setDirecting(inv)
    void load()
  }

  const finish = async () => {
    if (!directing) return
    const { error: err } = await supabase.from('cinematics').update({ status: 'revelada' }).eq('id', directing.id)
    if (err) { setError(err.message); return }
    void sendCinema('end', { id: directing.id })
    setDirecting(null)
    void load()
  }

  const remove = async (c: Cinematic) => {
    if (!window.confirm(`Excluir “${c.title}”? O vídeo continua no YouTube.`)) return
    const { error: err } = await supabase.from('cinematics').delete().eq('id', c.id)
    if (err) setError(err.message)
    void load()
  }

  const join = (c: Cinematic) => {
    window.dispatchEvent(new CustomEvent<CinemaInvite>(CINEMA_JOIN_EVENT, { detail: { id: c.id, title: c.title, youtube_id: c.youtube_id } }))
  }

  return (
    <div className="character-sheet mx-auto max-w-[96rem] px-4 sm:px-8 py-16">
      <Reveal trigger="mount">
        <Link to={isMestre ? '/player/mestre' : '/player/painel'} className="inline-flex items-center gap-1.5 font-body text-sm text-neutral-400 hover:text-white">
          <ArrowLeft size={14} /> Voltar
        </Link>
        <div className="mt-4 flex items-center gap-3">
          <Clapperboard size={26} strokeWidth={1.5} className="text-violet-300" />
          <h1 className="mt-2 font-title text-4xl font-bold tracking-tight text-white sm:text-5xl">Cinemáticas</h1>
        </div>
        <p className="mt-1 font-body text-sm text-neutral-400">
          {isMestre
            ? 'Cadastre, revele ao vivo para quem estiver online e encerre: depois ela fica salva aqui.'
            : 'As cinemáticas já reveladas pelo mestre, para reassistir quando quiser.'}
        </p>
      </Reveal>

      {isMestre && <div className="mt-8"><NewCinematic onCreated={() => void load()} /></div>}
      {error && <p className="mt-6 font-body text-sm text-red-300">{error}</p>}

      <div className="mt-8">
        {items === null ? (
          <p className="font-body text-sm text-neutral-400">Carregando…</p>
        ) : items.length === 0 ? (
          <div className="border border-dashed border-neutral-800 px-6 py-12 text-center">
            <Clapperboard size={24} strokeWidth={1.5} className="mx-auto text-neutral-500" />
            <p className="mt-3 font-body text-sm text-neutral-400">
              {isMestre ? 'Nenhuma cinemática cadastrada ainda.' : 'Nenhuma cinemática revelada ainda. Quando o mestre revelar uma, você recebe o convite aqui no site.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((c) => (
              <Card key={c.id} c={c} isMestre={isMestre}
                onReveal={() => void reveal(c)}
                onResume={() => setDirecting({ id: c.id, title: c.title, youtube_id: c.youtube_id })}
                onWatch={() => setWatching(c)}
                onJoin={() => join(c)}
                onDelete={() => void remove(c)} />
            ))}
          </div>
        )}
      </div>

      {directing && <LiveDirector cinematic={directing} onFinish={finish} onClose={() => setDirecting(null)} />}
      {watching && <Rewatch c={watching} onClose={() => setWatching(null)} />}
    </div>
  )
}
