import { useCallback, useEffect, useRef, useState } from 'react'
import { Music, Trash2, Upload, Volume2, VolumeX } from 'lucide-react'
import HudCorners from '@/components/HudCorners'
import { supabase } from '@/lib/supabase'

// 3.1: trilha do combate. Toca só no VTT, em ordem aleatória e igual para todos
// sem servidor de áudio: cada aparelho calcula pela hora qual faixa e qual ponto
// tocar (embaralhada a cada volta completa da lista). Volume e mudo são de cada um.

type Track = { id: string; name: string; path: string; url: string; duration_s: number }

const VOL_KEY = 'dl-musica-volume'
const MUTE_KEY = 'dl-musica-mudo'
const BUCKET = 'trilhas'

/** Gerador pseudoaleatório com semente (mesmo resultado em todos os aparelhos). */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Faixa e segundo que devem estar tocando agora. */
export function musicNow(tracks: Track[], nowMs: number): { track: Track; offset: number } | null {
  const total = tracks.reduce((s, t) => s + Number(t.duration_s), 0)
  if (!tracks.length || total <= 0) return null
  const now = nowMs / 1000
  const cycle = Math.floor(now / total)
  let pos = now - cycle * total
  const order = [...tracks].sort((a, b) => (a.id < b.id ? -1 : 1))
  const rnd = seeded(cycle)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  for (const t of order) {
    const d = Number(t.duration_s)
    if (pos < d) return { track: t, offset: pos }
    pos -= d
  }
  return { track: order[0], offset: 0 }
}

function audioDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const a = new Audio()
    a.preload = 'metadata'
    a.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(a.duration) }
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Arquivo de áudio inválido.')) }
    a.src = url
  })
}

export default function VttMusic({ isMaster, hud }: { isMaster: boolean; hud: string }) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [open, setOpen] = useState(false)
  const [volume, setVolume] = useState(() => Number(localStorage.getItem(VOL_KEY) ?? '0.4'))
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1')
  const [blocked, setBlocked] = useState(false)
  const [current, setCurrent] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('battle_music_tracks').select('id, name, path, url, duration_s')
    setTracks((data as Track[] | null) ?? [])
  }, [])
  useEffect(() => { void load() }, [load])

  useEffect(() => {
    localStorage.setItem(VOL_KEY, String(volume))
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
    if (audio.current) { audio.current.volume = volume; audio.current.muted = muted }
  }, [volume, muted])

  // A cada segundo: confere a faixa certa e corrige se escorregou mais de 2,5 s.
  const sync = useCallback(() => {
    const el = audio.current
    const now = musicNow(tracks, Date.now())
    if (!el) return
    if (!now) { el.pause(); setCurrent(null); return }
    if (el.dataset.trackId !== now.track.id) {
      el.dataset.trackId = now.track.id
      el.src = now.track.url
      el.currentTime = now.offset
      setCurrent(now.track.name)
    } else if (Math.abs(el.currentTime - now.offset) > 2.5) {
      el.currentTime = now.offset
    }
    if (el.paused) el.play().then(() => setBlocked(false), () => setBlocked(true))
  }, [tracks])

  useEffect(() => {
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.preload = 'auto'
    }
    audio.current.volume = volume
    audio.current.muted = muted
    sync()
    const t = setInterval(sync, 1000)
    return () => clearInterval(t)
    // volume/mudo têm efeito próprio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync])

  useEffect(() => () => { audio.current?.pause(); audio.current = null }, [])

  async function upload(files: FileList | null) {
    if (!files?.length) return
    for (const file of Array.from(files)) {
      setBusy('Enviando ' + file.name + '…')
      try {
        const duration = await audioDuration(file)
        const ext = (file.name.split('.').pop() || 'mp3').toLowerCase()
        const path = crypto.randomUUID() + '.' + ext
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'audio/mpeg' })
        if (upErr) throw upErr
        const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
        const name = file.name.replace(/\.[^.]+$/, '').slice(0, 120)
        const { error } = await supabase.from('battle_music_tracks').insert({ name, path, url, duration_s: Math.round(duration * 100) / 100 })
        if (error) throw error
      } catch (e) {
        setBusy('Falhou: ' + (e instanceof Error ? e.message : String(e)))
        await new Promise((r) => setTimeout(r, 2500))
      }
    }
    setBusy(null)
    void load()
  }

  async function remove(t: Track) {
    if (!window.confirm('Remover a faixa "' + t.name + '"?')) return
    await supabase.storage.from(BUCKET).remove([t.path])
    await supabase.from('battle_music_tracks').delete().eq('id', t.id)
    void load()
  }

  if (!tracks.length && !isMaster) return null
  return (
    <div className="relative">
      <button onClick={() => { setOpen((v) => !v); if (blocked) sync() }} title="Música" aria-label="Música" aria-expanded={open}
        className={'relative rounded-full p-2 transition-colors hover:text-white short:p-1.5 ' + (blocked || muted ? 'text-neutral-500' : 'text-neutral-300')}>
        {muted ? <VolumeX size={15} /> : <Music size={15} />}
        {blocked && !muted && tracks.length > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-violet-400" />}
      </button>
      {open && (
        <div className={'absolute right-0 top-full z-40 mt-2 w-64 border border-white/10 p-3 ' + hud}>
          <HudCorners color="rgba(255,255,255,0.45)" />
          <p className="font-body text-[11px] uppercase tracking-[0.2em] text-neutral-500">Trilha do combate</p>
          <p className="mt-1 truncate font-body text-xs text-neutral-200">{current ?? (tracks.length ? '…' : 'Sem faixas ainda')}</p>
          {blocked && tracks.length > 0 && (
            <button onClick={sync} className="mt-2 w-full rounded-[3px] bg-white px-3 py-1.5 font-body text-xs font-semibold text-neutral-950">Ativar som</button>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Ligar som' : 'Mudo'} className="text-neutral-300 hover:text-white">
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={volume} aria-label="Volume da música"
              onChange={(e) => { setVolume(Number(e.target.value)); if (muted) setMuted(false) }} className="w-full accent-violet-400" />
          </div>
          <p className="mt-1 font-body text-[11px] text-neutral-500">O volume é só seu.</p>
          {isMaster && (
            <div className="mt-3 border-t border-white/10 pt-2">
              <div className="max-h-40 overflow-y-auto">
                {tracks.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 py-0.5">
                    <span className="min-w-0 flex-1 truncate font-body text-[11px] text-neutral-300">{t.name}</span>
                    <span className="font-body text-[11px] tabular-nums text-neutral-500">{Math.floor(Number(t.duration_s) / 60)}:{String(Math.floor(Number(t.duration_s) % 60)).padStart(2, '0')}</span>
                    <button onClick={() => remove(t)} aria-label={'Remover ' + t.name} className="text-neutral-500 hover:text-red-300"><Trash2 size={12} /></button>
                  </div>
                ))}
              </div>
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-neutral-700 px-3 py-1.5 font-body text-xs text-neutral-300 hover:text-white">
                <Upload size={13} /> Adicionar faixas
                <input type="file" accept="audio/*" multiple className="hidden" disabled={!!busy} onChange={(e) => { void upload(e.target.files); e.target.value = '' }} />
              </label>
              {busy && <p className="mt-1 font-body text-[11px] text-amber-300">{busy}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
