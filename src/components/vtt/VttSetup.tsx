import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ImagePlus, Minus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ENEMY_TIER_CONFIG, calculateEpMax, calculateHpMax, rollInitiative, type EnemyTier } from '@/lib/diceEngine'
import { supabase } from '@/lib/supabase'
import HudCorners from '@/components/HudCorners'
import { uploadBattleMap } from '@/lib/mapUpload'

type RosterEntry = { id: string; name: string; level: number; portrait_url: string | null }
type EnemyTemplate = { id: string; name: string; tier: EnemyTier; level: number; resistance: number; intellect: number; portrait_url: string | null }
type Participante = { id: string; name: string; side: 'aliado' | 'inimigo' }

const TOKEN_SIZE = 0.06
const MAX_COPIES = 20
const TIER_TEXT: Record<EnemyTier, string> = { comum: 'text-red-300', elite: 'text-red-500', boss: 'text-red-600' }

function tokenPosition(side: 'aliado' | 'inimigo', index: number, total: number) {
  const x = side === 'aliado' ? 0.2 : 0.8
  const y = total <= 1 ? 0.5 : 0.18 + (0.64 * index) / (total - 1)
  return { x, y }
}

async function createTokens(battle: string, mapId: string, parts: Participante[]) {
  const allies = parts.filter((p) => p.side === 'aliado')
  const foes = parts.filter((p) => p.side === 'inimigo')
  const rows = [
    ...allies.map((p, i) => ({ p, ...tokenPosition('aliado', i, allies.length), z: 1 })),
    ...foes.map((p, i) => ({ p, ...tokenPosition('inimigo', i, foes.length), z: 2 })),
  ]
  const { error } = await supabase.from('battle_tokens').insert(rows.map((r) => ({
    battle_session_id: battle, map_id: mapId, participant_id: r.p.id, label: r.p.name, x: r.x, y: r.y, size: TOKEN_SIZE, z: r.z,
  })))
  if (error) throw new Error('Falha ao distribuir os tokens: ' + error.message)
}

function Portrait({ url, name }: { url: string | null; name: string }) {
  return url
    ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
    : <span className="flex h-full w-full items-center justify-center font-title text-base font-bold text-neutral-400">{name.slice(0, 2).toUpperCase()}</span>
}

export default function VttSetup({ mode, battleId, onDone }: { mode: 'create' | 'map'; battleId?: string; onDone: () => void }) {
  const [characters, setCharacters] = useState<RosterEntry[]>([])
  const [enemyTemplates, setEnemyTemplates] = useState<EnemyTemplate[]>([])
  const [selectedChars, setSelectedChars] = useState<string[]>([])
  const [enemyCounts, setEnemyCounts] = useState<Record<string, number>>({})
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (mode !== 'create') return
    supabase.from('characters').select('id, name, level, portrait_url').eq('status', 'active').order('name').then(({ data }) => setCharacters((data as RosterEntry[]) ?? []))
    supabase.from('enemies').select('id, name, tier, level, resistance, intellect, portrait_url').order('name').then(({ data }) => setEnemyTemplates((data as EnemyTemplate[]) ?? []))
  }, [mode])

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  function pickFile(f: File | null) {
    setFile(f)
    setPreviewUrl(f ? URL.createObjectURL(f) : null)
  }
  function toggleChar(id: string) {
    setSelectedChars((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  function addCopies(id: string, delta: number) {
    setEnemyCounts((prev) => ({ ...prev, [id]: Math.max(0, Math.min(MAX_COPIES, (prev[id] ?? 0) + delta)) }))
  }
  const totalEnemies = Object.values(enemyCounts).reduce((a, b) => a + b, 0)
  const allSelected = characters.length > 0 && selectedChars.length === characters.length

  async function defineMap() {
    if (!battleId || !file || busy) return
    setBusy(true); setError(null)
    try {
      const imageUrl = await uploadBattleMap(file)
      const { data: mapRow, error: mapError } = await supabase.from('battle_maps')
        .upsert({ battle_session_id: battleId, image_url: imageUrl }, { onConflict: 'battle_session_id' })
        .select('id').single()
      if (mapError || !mapRow) throw new Error('Falha ao salvar o mapa.')
      const { data: parts } = await supabase.from('battle_participants').select('id, name, side').eq('battle_session_id', battleId)
      const { count } = await supabase.from('battle_tokens').select('id', { count: 'exact', head: true }).eq('battle_session_id', battleId)
      if (!count) await createTokens(battleId, mapRow.id, (parts as Participante[]) ?? [])
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao definir o mapa.')
    } finally { setBusy(false) }
  }

  async function startBattle() {
    if (busy) return
    if (!file) { setError('Envie a imagem do mapa.'); return }
    if (!selectedChars.length && !totalEnemies) { setError('Selecione pelo menos um participante.'); return }
    setBusy(true); setError(null)
    let createdBattleId: string | null = null
    const instanceIds: string[] = []
    try {
      const imageUrl = await uploadBattleMap(file)
      const { data: session, error: sErr } = await supabase.from('battle_sessions').insert({ status: 'setup' }).select('id').single()
      if (sErr || !session) throw new Error('Não foi possível preparar o combate.')
      createdBattleId = session.id
      const enemyPlan = Object.entries(enemyCounts).flatMap(([id, c]) => Array.from({ length: c }, () => id))
      const charRows = characters.filter((c) => selectedChars.includes(c.id))
      type Insert = { battle_session_id: string; character_id?: string; enemy_instance_id?: string; name: string; side: string; initiative_roll: number; initiative_bonus: number; initiative_total: number }
      const toInsert: Insert[] = charRows.map((c) => {
        const init = rollInitiative(c.level)
        return { battle_session_id: session.id, character_id: c.id, name: c.name, side: 'aliado', initiative_roll: init.roll, initiative_bonus: init.bonus, initiative_total: init.total }
      })
      const instances = enemyPlan.flatMap((templateId) => {
        const enemy = enemyTemplates.find((row) => row.id === templateId)
        if (!enemy) return []
        const mult = ENEMY_TIER_CONFIG[enemy.tier].vidaMult
        const id = crypto.randomUUID()
        instanceIds.push(id)
        const init = rollInitiative(enemy.level)
        toInsert.push({ battle_session_id: session.id, enemy_instance_id: id, name: enemy.name, side: 'inimigo', initiative_roll: init.roll, initiative_bonus: init.bonus, initiative_total: init.total })
        return [{
          id, enemy_id: enemy.id, label: enemy.name,
          hp_current: Math.round(calculateHpMax(enemy) * mult),
          ep_current: Math.round(calculateEpMax(enemy) * mult),
        }]
      })
      // Todas as cópias numa inserção só (antes era uma ida ao banco por inimigo).
      if (instances.length) {
        const { error } = await supabase.from('enemy_instances').insert(instances)
        if (error) throw new Error('Não foi possível criar as cópias dos inimigos.')
      }
      const { data: inserted, error: partError } = await supabase.from('battle_participants').insert(toInsert).select('id, name, side')
      if (partError || !inserted) throw new Error('Não foi possível salvar os participantes.')
      const { error: actError } = await supabase.from('battle_sessions').update({ status: 'active' }).eq('id', session.id)
      if (actError) throw new Error('Não foi possível ativar o combate.')
      const { data: mapRow, error: mapError } = await supabase.from('battle_maps').insert({ battle_session_id: session.id, image_url: imageUrl }).select('id').single()
      if (mapError || !mapRow) throw new Error('Falha ao salvar o mapa.')
      await createTokens(session.id, mapRow.id, inserted as Participante[])
      onDone()
    } catch (e) {
      let cleanupFailed = false
      if (createdBattleId) { const r = await supabase.from('battle_sessions').delete().eq('id', createdBattleId); cleanupFailed = !!r.error }
      if (instanceIds.length) { const r = await supabase.from('enemy_instances').delete().in('id', instanceIds); cleanupFailed = cleanupFailed || !!r.error }
      setError((e instanceof Error ? e.message : 'Falha ao iniciar a mesa.') + (cleanupFailed ? ' A limpeza ficou incompleta.' : ' Nada parcial foi mantido.'))
    } finally { setBusy(false) }
  }

  return (
    <div className="vtt-root vtt-setup mx-auto max-w-5xl px-4 py-8">
      <Link to="/player" className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
        <ArrowLeft size={14} /> Voltar
      </Link>
      <h1 className="font-title font-bold text-2xl">{mode === 'create' ? 'Preparar mesa de combate' : 'Definir mapa do combate'}</h1>
      <p className="mt-2 font-body text-sm text-neutral-400">
        {mode === 'create'
          ? 'Envie o mapa e toque em quem participa. Os tokens são posicionados automaticamente.'
          : 'Envie o mapa deste combate. Os tokens dos participantes são posicionados automaticamente.'}
      </p>

      <div className={'mt-6 grid gap-8 ' + (mode === 'create' ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : '')}>
        <label className="group block cursor-pointer">
          <span className="font-body text-sm text-neutral-300">Mapa</span>
          <div className="mt-2 aspect-[16/9] w-full overflow-hidden rounded-lg border border-dashed border-neutral-700 bg-neutral-900 transition-colors group-hover:border-violet-400">
            {previewUrl
              ? <img src={previewUrl} alt="" className="h-full w-full object-cover" />
              : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-2 font-body text-xs text-neutral-500">
                  <ImagePlus size={28} strokeWidth={1.5} />
                  Toque para escolher a imagem
                </span>
              )}
          </div>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files ? e.target.files[0] : null)} />
          {file && <span className="mt-1 block truncate font-body text-[12px] text-neutral-500">{file.name}</span>}
        </label>

        {mode === 'create' && (
          <div className="flex flex-col gap-8">
            <section>
              <div className="flex items-center justify-between">
                <p className="font-body text-sm text-neutral-300">Aliados <span className="text-neutral-500">({selectedChars.length})</span></p>
                {characters.length > 0 && (
                  <button type="button" onClick={() => setSelectedChars(allSelected ? [] : characters.map((c) => c.id))} className="font-body text-[12px] text-neutral-400 hover:text-white">
                    {allSelected ? 'Limpar' : 'Todos'}
                  </button>
                )}
              </div>
              {characters.length === 0 && <p className="mt-2 font-body text-xs text-neutral-400">Nenhuma ficha ativa.</p>}
              <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-3">
                {characters.map((c) => {
                  const on = selectedChars.includes(c.id)
                  return (
                    <button key={c.id} type="button" onClick={() => toggleChar(c.id)} aria-pressed={on} title={`${c.name} · Nv. ${c.level}`} className="flex flex-col items-center gap-1.5">
                      <span className={'relative h-16 w-16 rounded-[3px] bg-neutral-900 p-1 transition ' + (on ? 'vtt-pick-on text-sky-400' : 'opacity-55 grayscale hover:opacity-90 text-neutral-400')}>
                        <span className="block h-full w-full overflow-hidden rounded-[2px]"><Portrait url={c.portrait_url} name={c.name} /></span>
                        <HudCorners color="currentColor" />
                        {on && <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-[2px] bg-sky-400 text-neutral-950"><Check size={13} strokeWidth={3} /></span>}
                      </span>
                      <span className={'w-full truncate text-center font-body text-[12px] ' + (on ? 'text-white' : 'text-neutral-500')}>{c.name.split(/\s+/)[0]}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section>
              <p className="font-body text-sm text-neutral-300">Inimigos <span className="text-neutral-500">({totalEnemies})</span></p>
              {enemyTemplates.length === 0 && <p className="mt-2 font-body text-xs text-neutral-400">Nenhum inimigo cadastrado.</p>}
              <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-3">
                {enemyTemplates.map((en) => {
                  const n = enemyCounts[en.id] ?? 0
                  return (
                    <div key={en.id} className="relative flex flex-col items-center gap-1.5">
                      <button type="button" onClick={() => addCopies(en.id, 1)} title={`${en.name} · ${ENEMY_TIER_CONFIG[en.tier].label} Nv. ${en.level} (toque para somar)`} className={'relative h-16 w-16 rounded-[3px] bg-neutral-900 p-1 transition ' + (n ? 'vtt-pick-on ' + TIER_TEXT[en.tier] : 'opacity-55 grayscale hover:opacity-90 text-neutral-400')}>
                        <span className="block h-full w-full overflow-hidden rounded-[2px]"><Portrait url={en.portrait_url} name={en.name} /></span>
                        <HudCorners color="currentColor" />
                      </button>
                      {n > 0 && (
                        <>
                          <span className="absolute -right-0.5 top-0 flex h-6 min-w-6 items-center justify-center rounded-[2px] bg-red-500 px-1 font-body text-[12px] font-bold text-white">{n}</span>
                          <button type="button" onClick={() => addCopies(en.id, -1)} aria-label={`Remover uma cópia de ${en.name}`} className="absolute -left-0.5 top-0 flex h-6 w-6 items-center justify-center rounded-full border border-neutral-600 bg-neutral-950 text-neutral-300 hover:text-white">
                            <Minus size={12} />
                          </button>
                        </>
                      )}
                      <span className={'w-full truncate text-center font-body text-[12px] ' + (n ? 'text-white' : 'text-neutral-500')}>{en.name}</span>
                      <span className="-mt-1 font-body text-[12px] text-neutral-400">{ENEMY_TIER_CONFIG[en.tier].label}</span>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-6 font-body text-sm text-red-300">{error}</p>}

      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" disabled={busy || !file} onClick={mode === 'create' ? startBattle : defineMap} className="rounded bg-white px-5 py-2 font-body text-sm font-semibold text-neutral-950 disabled:opacity-50">
          {busy ? 'Enviando...' : mode === 'create' ? 'Iniciar mesa de combate' : 'Salvar mapa'}
        </button>
      </div>
    </div>
  )
}
