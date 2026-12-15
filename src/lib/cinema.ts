// 3.4 — Cinemáticas: vídeos do YouTube (não listados) revelados ao vivo pelo mestre.
// A sincronia (play/pause/tempo) passa por um canal de broadcast do Realtime;
// o banco guarda só a lista e o status de cada cinemática.
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type CinematicStatus = 'oculta' | 'ao_vivo' | 'revelada'
export type Cinematic = {
  id: string
  title: string
  youtube_id: string
  status: CinematicStatus
  revealed_at: string | null
  created_at: string
}

/** Estado que o mestre transmite: o player segue esse tempo. */
export type CinemaState = { id: string; playing: boolean; t: number }
export type CinemaInvite = { id: string; title: string; youtube_id: string }

/** Aceita youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID ou só o ID. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
  try {
    const url = new URL(s.startsWith('http') ? s : 'https://' + s)
    const host = url.hostname.replace(/^www\.|^m\./, '')
    if (host === 'youtu.be') return valid(url.pathname.slice(1).split('/')[0])
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = url.searchParams.get('v')
      if (v) return valid(v)
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)
      if (m) return valid(m[1])
    }
  } catch {
    return null
  }
  return null
}
const valid = (id: string | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null)

export const thumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

// ---------- API do player do YouTube (carregada uma vez, sob demanda) ----------
type YTNamespace = {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number }
}
export type YTPlayer = {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  mute(): void
  unMute(): void
  destroy(): void
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let apiPromise: Promise<YTNamespace> | null = null
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => { prev?.(); if (window.YT) resolve(window.YT) }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.async = true
      s.onerror = () => { apiPromise = null; reject(new Error('Não foi possível carregar o player do YouTube.')) }
      document.head.appendChild(s)
    })
  }
  return apiPromise
}

// ---------- Canal da sessão ao vivo (um por aba) ----------
const TOPIC = 'cinema-live'
type Handlers = {
  invite?: (p: CinemaInvite) => void
  state?: (p: CinemaState) => void
  end?: (p: { id: string }) => void
  hello?: (p: { id: string; user: string; name: string }) => void
}
let shared: { channel: RealtimeChannel; ready: Promise<void> } | null = null
const listeners = new Set<Handlers>()

function channel() {
  if (!shared) {
    const ch = supabase.channel(TOPIC)
    for (const ev of ['invite', 'state', 'end', 'hello'] as const) {
      ch.on('broadcast', { event: ev }, ({ payload }) => {
        for (const h of listeners) (h[ev] as ((p: unknown) => void) | undefined)?.(payload)
      })
    }
    const ready = new Promise<void>((resolve) => {
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve()
      })
    })
    shared = { channel: ch, ready }
  }
  return shared
}

/** Ouve o canal ao vivo; devolve a função para sair. */
export function listenCinema(h: Handlers): () => void {
  listeners.add(h)
  channel()
  return () => {
    listeners.delete(h)
    if (shared && listeners.size === 0) {
      void supabase.removeChannel(shared.channel)
      shared = null
    }
  }
}

export async function sendCinema(event: 'invite', p: CinemaInvite): Promise<void>
export async function sendCinema(event: 'state', p: CinemaState): Promise<void>
export async function sendCinema(event: 'end', p: { id: string }): Promise<void>
export async function sendCinema(event: 'hello', p: { id: string; user: string; name: string }): Promise<void>
export async function sendCinema(event: string, payload: unknown): Promise<void> {
  const { channel: ch, ready } = channel()
  await ready
  await ch.send({ type: 'broadcast', event, payload })
}
