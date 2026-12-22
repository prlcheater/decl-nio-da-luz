import { useCallback, useEffect, useRef, useState } from 'react'
import { Music, Play, Square, Trash2, Upload, Volume2, VolumeX } from 'lucide-react'
import HudCorners from '@/components/HudCorners'
import { supabase } from '@/lib/supabase'

// 3.1: trilha do combate. Toca só no VTT, em ordem aleatória e igual para todos
// sem servidor de áudio: cada aparelho calcula pela hora qual faixa e qual ponto
// tocar (embaralhada a cada volta completa da lista). Volume e mudo são de cada um.
// 5.8: só toca depois que o mestre inicia (a conta começa ali), sempre entrando com
// fade de 4,5 s; para na hora quando o mestre para ou o combate acaba.

type Track = { id: string; name: string; path: string; url: string; duration_s: number }

const VOL_KEY = 'dl-musica-volume'
const MUTE_KEY = 'dl-musica-mudo'
const BUCKET = 'trilhas'
/** Entrada suave da música, em ms. */
export const FADE_MUSICA = 4500
/** Volume do fade: 0 no início, o volume escolhido depois de FADE_MUSICA. */
export const volumeNoFade = (volume: number, ms: number) => volume * Math.max(0, Math.min(1, ms / FADE_MUSICA))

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

export default function VttMusic({ isMaster, battleId, startedAt, onChange }: {
  isMaster: boolean; hud: string; battleId: string
  /** Hora em que o mestre iniciou; null = ainda não. */
  startedAt: string | null
  /** Mudança feita aqui pelo mestre, para a tela dele não esperar o Realtime. */
  onChange: (startedAt: string | null) => void
}) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [open, setOpen] = useState(false)
  const [volume, setVolume] = useState(() => Number(localStorage.getItem(VOL_KEY) ?? '0.4'))
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1')
  const [blocked, setBlocked] = useState(false)
  const [current, setCurrent] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  /** Quando este aparelho começou a tocar, para o fade. */
  const fadeFrom = useRef<number | null>(null)
  const vol = useRef({ volume, muted })
  vol.current = { volume, muted }
  const [aviso, setAviso] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const inicio = startedAt ? Date.parse(startedAt) : null

  const load = useCallback(async () => {
    const { data } = await supabase.from('battle_music_tracks').select('id, name, path, url, duration_s')
    setTracks((data as Track[] | null) ?? [])
  }, [])
  useEffect(() => { void load() }, [load])

  useEffect(() => {
    localStorage.setItem(VOL_KEY, String(volume))
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
    if (audio.current) { audio.current.muted = muted; if (fadeFrom.current === null || performance.now() - fadeFrom.current >= FADE_MUSICA) audio.current.volume = volume }
  }, [volume, muted])

  // Mestre iniciou: avisa todo mundo onde fica o volume.
  useEffect(() => {
    if (!inicio || Date.now() - inicio > 20000) return
    setAviso(true)
    const t = setTimeout(() => setAviso(false), 7000)
    return () => clearTimeout(t)
  }, [inicio])

  /** Sobe o volume de 0 até o escolhido em FADE_MUSICA (no iPhone o volume é do sistema). */
  const fade = useCallback(() => {
    fadeFrom.current = performance.now()
    const passo = () => {
      const el = audio.current, de = fadeFrom.current
      if (!el || de === null) return
      const ms = performance.now() - de
      el.volume = volumeNoFade(vol.current.volume, ms)
      if (ms < FADE_MUSICA) requestAnimationFrame(passo)
    }
    passo()
  }, [])

  // A cada segundo: confere a faixa certa e corrige se escorregou mais de 2,5 s.
  const sync = useCallback(() => {
    const el = audio.current
    const now = inicio === null ? null : musicNow(tracks, Math.max(0, Date.now() - inicio))
    if (!el) return
    if (!now) { el.pause(); el.removeAttribute('data-track-id'); fadeFrom.current = null; setCurrent(null); return }
    if (el.dataset.trackId !== now.track.id) {
      el.dataset.trackId = now.track.id
      el.src = now.track.url
      el.currentTime = now.offset
      setCurrent(now.track.name)
    } else if (Math.abs(el.currentTime - now.offset) > 2.5) {
      el.currentTime = now.offset
    }
    if (el.paused) {
      if (fadeFrom.current === null) el.volume = 0
      el.play().then(() => { setBlocked(false); if (fadeFrom.current === null) fade() }, () => setBlocked(true))
    }
  }, [tracks, inicio, fade])

  useEffect(() => {
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.preload = 'auto'
    }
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

  async function mandar(tocar: boolean) {
    setErro(null)
    const valor = tocar ? new Date().toISOString() : null
    const { error } = await supabase.from('battle_sessions').update({ music_started_at: valor }).eq('id', battleId)
    if (error) { setErro(error.message.includes('music_started_at') ? 'Rode o patch 46 no Supabase.' : error.message); return }
    onChange(valor)
  }

  if (!tracks.length && !isMaster) return null
  return (
    <div className="relative">
      <button onClick={() => { setOpen((v) => !v); if (blocked) sync() }} title="Música" aria-label="Música" aria-expanded={open}
        className={'relative rounded-full p-2.5 transition-colors hover:text-white short:p-1.5 ' + (blocked || muted ? 'text-neutral-500' : 'text-neutral-300')}>
        {muted ? <VolumeX size={17} /> : <Music size={17} />}
        {blocked && !muted && inicio !== null && tracks.length > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-violet-400" />}
      </button>
      {aviso && !open && (
        <button onClick={() => { setOpen(true); setAviso(false) }} className={'vtt-musica-aviso absolute right-0 top-full z-40 mt-2 w-60 rounded-lg border border-violet-400/60 bg-neutral-950 px-3 py-2 text-left font-body text-xs text-violet-100 shadow-xl'}>
          <span className="block font-semibold text-white">A música vai começar</span>
          Toque aqui para o volume ou o mudo.
        </button>
      )}
      {open && (
        <div className={'absolute right-0 top-full z-40 mt-2 w-64 border border-white/10 bg-neutral-950 p-3 shadow-xl'}>
          <HudCorners color="rgba(255,255,255,0.45)" />
          <p className="font-body text-[11px] uppercase tracking-[0.2em] text-neutral-500">Trilha do combate</p>
          <p className="mt-1 truncate font-body text-xs text-neutral-200">{!tracks.length ? 'Sem faixas ainda' : inicio === null ? (isMaster ? 'Em silêncio. Inicie quando quiser.' : 'O mestre ainda não iniciou a música.') : current ?? '…'}</p>
          {isMaster && tracks.length > 0 && (
            <button onClick={() => void mandar(inicio === null)} className={'mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-[3px] px-3 font-body text-sm font-semibold ' + (inicio === null ? 'bg-violet-500 text-white hover:bg-violet-400' : 'border border-neutral-600 text-neutral-200 hover:text-white')}>
              {inicio === null ? <><Play size={15} /> Iniciar música</> : <><Square size={13} /> Parar música</>}
            </button>
          )}
          {erro && <p className="mt-1 font-body text-[11px] text-amber-300">{erro}</p>}
          {blocked && inicio !== null && tracks.length > 0 && (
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
