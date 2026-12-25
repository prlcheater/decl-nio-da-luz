import TextoNegrito from '@/components/TextoNegrito'
import Voltar from '@/components/Voltar'
import AbilityBuilder, { type AbilityInput } from '@/components/AbilityBuilder'
import { saveAbility, updateAbility } from '@/lib/saveAbility'
import { GameIcon, abilityElement } from '@/lib/abilityIcons'
import EffectChips from '@/components/EffectChips'
import AbilityCombatStatus from '@/components/AbilityCombatStatus'
import DadosPanel from '@/components/DadosPanel'
import { defaultEffect, type AbilityDefinition, type EffectKind } from '@/lib/abilityDefinition'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  UserRound,
  Camera,
  Swords,
  Shield,
  Footprints,
  Brain,
  Handshake,
  ChevronUp,
  ChevronDown,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import GlowCard from '@/components/GlowCard'
import ImageCropModal from '@/components/ImageCropModal'
import CutinEditor from '@/components/CutinEditor'
import { ELEMENTS, GRADIENT_COLORS } from '@/lib/gameData'
import ShieldEditor from '@/components/ShieldEditor'
import type { ShieldTipo } from '@/lib/shield'
import { ENEMY_TIER_CONFIG, calculateEpMax, calculateHpMax, type AbilityTier, type EnemyTier, type TipoEfeito } from '@/lib/diceEngine'

const inputClass =
  'w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 font-body text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none'

const TRAITS_META = [
  { key: 'attack' as const, label: 'Ataque', icon: Swords },
  { key: 'resistance' as const, label: 'Resistência', icon: Shield },
  { key: 'agility' as const, label: 'Agilidade', icon: Footprints },
  { key: 'intellect' as const, label: 'Intelecto', icon: Brain },
  { key: 'charisma' as const, label: 'Carisma', icon: Handshake },
]

const ABILITY_TIERS: { id: AbilityTier; label: string; color: string }[] = [
  { id: 'comum', label: 'Comum', color: '#9ca3af' },
  { id: 'especial', label: 'Especial', color: '#818cf8' },
  { id: 'suprema', label: 'Suprema', color: '#f472b6' },
]

type EnemyRow = {
  id: string
  name: string
  portrait_url: string | null
  // 3.6: Skill Cut-in (patch 32).
  ult_image_url?: string | null
  cutin_images?: string[] | null
  tier: EnemyTier
  level: number
  attack: number
  resistance: number
  agility: number
  intellect: number
  charisma: number
  element_id: string | null
  elements: { name: string } | null
  // 5.11: escudo (patch 48).
  shield_tipo?: ShieldTipo
  shield_elemento?: string | null
  shield_fraqueza?: string | null
  shield_max?: number
}

type AbilityRow = {
  ability_id: string
  level: number
  abilities: { name: string; description: string | null; type: AbilityTier; tipo_efeito: TipoEfeito; definition?: AbilityDefinition | null; combat_enabled?: boolean | null; icon?: string | null }
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 font-body text-[12px] uppercase tracking-wide"
      style={{ borderColor: color, color }}
    >
      {label}
    </span>
  )
}

export default function FichaInimigo() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isMestre, loading: authLoading } = useAuth()

  const [enemy, setEnemy] = useState<EnemyRow | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [abilities, setAbilities] = useState<AbilityRow[]>([])
  const [editingAbility, setEditingAbility] = useState<string | null>(null)
  const [elements, setElements] = useState<{ id: string; name: string }[]>([])
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [instanceLabel, setInstanceLabel] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function load() {
    const { data, error } = await supabase.from('enemies').select('*, elements(name)').eq('id', id).maybeSingle()
    if (error) {
      setLoadError(error.message)
      setEnemy(null)
      return
    }
    setLoadError(null)
    setEnemy((data as EnemyRow | null) ?? null)
    if (!data) return
    const { data: abilityRows } = await supabase
      .from('enemy_abilities')
      .select('ability_id, level, abilities(name, description, type, tipo_efeito, definition, combat_enabled, icon)')
      .eq('enemy_id', data.id)
    setAbilities((abilityRows as unknown as AbilityRow[]) ?? [])
  }

  useEffect(() => {
    if (authLoading || !isMestre) return
    load()
    supabase.from('elements').select('id, name').order('name').then(({ data }) => setElements(data ?? []))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, authLoading, isMestre])

  if (authLoading) return null
  if (!isMestre) return <Navigate to="/player" replace />
  if (enemy === undefined) return null
  if (!enemy) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <p className="font-title font-semibold text-xl text-neutral-200">
          {loadError ? 'Não deu pra carregar esse inimigo.' : 'Inimigo não encontrado.'}
        </p>
        {loadError && <p className="mt-2 font-body text-sm text-red-400">{loadError}</p>}
        <Voltar to="/player/mestre/fichas#inimigos" className="mt-4">Inimigos</Voltar>
      </div>
    )
  }

  const element = ELEMENTS.find((el) => el.name === enemy.elements?.name)
  const elementGradient = element?.gradient ?? [GRADIENT_COLORS[0], GRADIENT_COLORS[2]]

  async function persist(patch: Partial<EnemyRow>) {
    setEnemy((prev) => (prev ? { ...prev, ...patch } : prev))
    await supabase.from('enemies').update(patch).eq('id', enemy!.id)
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) setPendingFile(file)
  }

  function adjustTrait(key: 'attack' | 'resistance' | 'agility' | 'intellect' | 'charisma', delta: number) {
    persist({ [key]: Math.max(0, enemy![key] + delta) } as Partial<EnemyRow>)
  }

  async function addAbility(value: AbilityInput) {
    await saveAbility('enemy', enemy!.id, value)
    await load()
  }

  async function editAbility(abilityId: string, value: AbilityInput) {
    await updateAbility('enemy', enemy!.id, abilityId, value)
    setEditingAbility(null)
    await load()
  }

  async function removeAbility(abilityId: string) {
    await supabase.from('enemy_abilities').delete().eq('enemy_id', enemy!.id).eq('ability_id', abilityId)
    setAbilities((prev) => prev.filter((a) => a.ability_id !== abilityId))
  }

  async function handleDelete() {
    await supabase.from('enemies').delete().eq('id', enemy!.id)
    navigate('/player/mestre/fichas#inimigos')
  }

  async function instantiate() {
    const mult = ENEMY_TIER_CONFIG[enemy!.tier].vidaMult
    const hpMax = Math.round(calculateHpMax({ resistance: enemy!.resistance, level: enemy!.level }) * mult)
    const epMax = Math.round(calculateEpMax({ intellect: enemy!.intellect, level: enemy!.level }) * mult)
    await supabase.from('enemy_instances').insert({
      enemy_id: enemy!.id,
      label: instanceLabel.trim() || null,
      hp_current: hpMax,
      ep_current: epMax,
    })
    setInstanceLabel('')
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      {pendingFile && (
        <ImageCropModal
          file={pendingFile}
          onCancel={() => setPendingFile(null)}
          onConfirm={(dataUrl) => {
            persist({ portrait_url: dataUrl })
            setPendingFile(null)
          }}
        />
      )}

      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id="inimigo-element-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={elementGradient[0]} />
            <stop offset="100%" stopColor={elementGradient[1]} />
          </linearGradient>
        </defs>
      </svg>

      <Reveal className="flex items-center justify-between gap-4">
        <Voltar to="/player/mestre/fichas#inimigos">Inimigos</Voltar>
        {confirmingDelete ? (
          <div className="flex items-center gap-2">
            <span className="font-body text-xs text-neutral-400">Excluir de vez?</span>
            <button onClick={handleDelete} className="rounded bg-red-500/90 px-2.5 py-1 font-body text-xs font-semibold text-white hover:bg-red-500">
              Sim
            </button>
            <button onClick={() => setConfirmingDelete(false)} className="rounded border border-neutral-700 px-2.5 py-1 font-body text-xs text-neutral-400 hover:text-white">
              Não
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmingDelete(true)}
            className="flex items-center gap-1.5 font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-red-400"
          >
            <Trash2 size={14} strokeWidth={1.75} />
            Excluir inimigo
          </button>
        )}
      </Reveal>

      <Reveal delay={60} className="mt-4">
        <GlowCard contentClassName="p-6">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-left">
            <div className="group relative h-28 w-28 shrink-0 overflow-hidden rounded-full border-2 border-neutral-700 bg-neutral-900">
              {enemy.portrait_url ? (
                <img src={enemy.portrait_url} alt={enemy.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <UserRound size={44} strokeWidth={1.25} className="text-neutral-500" />
                </div>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                aria-label="Alterar foto do inimigo"
                className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              >
                <Camera size={22} strokeWidth={1.75} />
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </div>

            <div className="flex-1">
              {editingName ? (
                <div className="flex flex-col gap-2">
                  <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} className={inputClass} placeholder="Nome" />
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        persist({ name: nameDraft.trim() || enemy.name })
                        setEditingName(false)
                      }}
                      className="rounded bg-white px-3 py-1.5 font-body text-xs font-semibold text-neutral-950"
                    >
                      Salvar
                    </button>
                    <button onClick={() => setEditingName(false)} className="rounded border border-neutral-700 px-3 py-1.5 font-body text-xs text-neutral-400">
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h1 className="font-title font-bold text-3xl text-neutral-100">{enemy.name}</h1>
                  <button
                    onClick={() => {
                      setNameDraft(enemy.name)
                      setEditingName(true)
                    }}
                    className="mt-2 flex items-center gap-1 font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-white"
                  >
                    <Pencil size={11} strokeWidth={1.75} /> Editar
                  </button>
                </>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-4">
                <div>
                  <label className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Tier</label>
                  <select
                    value={enemy.tier}
                    onChange={(e) => persist({ tier: e.target.value as EnemyTier })}
                    className={`${inputClass} w-32 py-1.5 text-xs`}
                  >
                    {Object.entries(ENEMY_TIER_CONFIG).map(([tid, meta]) => (
                      <option key={tid} value={tid}>{meta.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Elemento</label>
                  <select
                    value={enemy.element_id ?? ''}
                    onChange={(e) => persist({ element_id: e.target.value || null })}
                    className={`${inputClass} w-40 py-1.5 text-xs`}
                  >
                    <option value="">Nenhum</option>
                    {elements.map((el) => (
                      <option key={el.id} value={el.id}>{el.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-body text-[12px] uppercase tracking-wide text-neutral-400">Nível</label>
                  <div className="flex items-center gap-1.5">
                    <p className="font-title font-bold text-lg text-neutral-100">{enemy.level}</p>
                    <div className="flex flex-col">
                      <button onClick={() => persist({ level: enemy.level + 1 })} aria-label="Aumentar nível" className="text-neutral-400 hover:text-white">
                        <ChevronUp size={13} strokeWidth={2} />
                      </button>
                      <button
                        onClick={() => persist({ level: Math.max(1, enemy.level - 1) })}
                        aria-label="Diminuir nível"
                        className="-mt-1 text-neutral-400 hover:text-white"
                      >
                        <ChevronDown size={13} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                </div>
                {/* 2.7: vida e energia que a ficha terá ao entrar no combate (já com o tier). */}
                <div title="Vida máxima (já com o multiplicador do tier)">
                  <p className="mb-1 font-body text-[12px] uppercase tracking-wide text-neutral-400">Vida</p>
                  <p className="font-title text-lg font-bold tabular-nums text-red-300">{Math.round(calculateHpMax({ resistance: enemy.resistance, level: enemy.level }) * ENEMY_TIER_CONFIG[enemy.tier].vidaMult)}</p>
                </div>
                <div title="Energia máxima (já com o multiplicador do tier)">
                  <p className="mb-1 font-body text-[12px] uppercase tracking-wide text-neutral-400">Energia</p>
                  <p className="font-title text-lg font-bold tabular-nums text-sky-300">{Math.round(calculateEpMax({ intellect: enemy.intellect, level: enemy.level }) * ENEMY_TIER_CONFIG[enemy.tier].vidaMult)}</p>
                </div>
              </div>
            </div>

            {element && (
              <div className="flex shrink-0 flex-col items-center gap-2 sm:ml-auto">
                <span title={`${element.name} — ${element.epithet}`}>
                  <element.icon size={36} strokeWidth={1.5} style={{ stroke: 'url(#inimigo-element-gradient)' }} />
                </span>
              </div>
            )}
          </div>
        </GlowCard>
      </Reveal>

      {/* 3.6: Skill Cut-in do inimigo (sobe no VTT quando ele usa uma Suprema). */}
      <CutinEditor who="o inimigo" images={enemy.cutin_images ?? []} selected={enemy.ult_image_url ?? null} onSave={(patch) => persist(patch)} />

      {/* 5.11: escudo (elemental ou de energia). */}
      <Reveal delay={90} className="mt-10">
        <ShieldEditor hpMax={Math.round(calculateHpMax({ resistance: enemy.resistance, level: enemy.level }) * ENEMY_TIER_CONFIG[enemy.tier].vidaMult)}
          value={{ shield_tipo: enemy.shield_tipo ?? 'nenhum', shield_elemento: enemy.shield_elemento ?? null, shield_fraqueza: enemy.shield_fraqueza ?? null, shield_max: enemy.shield_max ?? 0 }}
          onSave={(c) => void persist(c)} />
      </Reveal>

      <Reveal delay={110} className="mt-10">
        <h2 className="font-title font-semibold text-xl text-neutral-100">Traços</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {TRAITS_META.map((trait) => (
            <GlowCard key={trait.key} contentClassName="p-4 text-center">
              <trait.icon size={20} strokeWidth={1.5} className="mx-auto text-neutral-400" />
              <div className="mt-2 flex items-center justify-center gap-1.5">
                <p className="font-title font-bold text-xl text-neutral-100">{enemy[trait.key]}</p>
                <div className="flex flex-col">
                  <button
                    onClick={() => adjustTrait(trait.key, 1)}
                    aria-label={`Aumentar ${trait.label}`}
                    className="text-neutral-400 transition-colors duration-300 hover:text-white"
                  >
                    <ChevronUp size={13} strokeWidth={2} />
                  </button>
                  <button
                    onClick={() => adjustTrait(trait.key, -1)}
                    aria-label={`Diminuir ${trait.label}`}
                    className="-mt-1 text-neutral-400 transition-colors duration-300 hover:text-white"
                  >
                    <ChevronDown size={13} strokeWidth={2} />
                  </button>
                </div>
              </div>
              <p className="font-body text-[12px] uppercase tracking-wide text-neutral-500">{trait.label}</p>
            </GlowCard>
          ))}
        </div>
      </Reveal>

      <Reveal delay={140} className="mt-10">
        <h2 className="font-title font-semibold text-xl text-neutral-100">Dados</h2>
        <div className="mt-4">
          <DadosPanel traits={enemy} actorName={enemy.name} source="enemy" enemyId={enemy.id} />
        </div>
      </Reveal>
      <Reveal delay={160} className="mt-10">
        <h2 className="font-title font-semibold text-xl text-neutral-100">Habilidades</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {abilities.map((a) => {
            const tierMeta = ABILITY_TIERS.find((t) => t.id === a.abilities.type) ?? ABILITY_TIERS[0]
            if (editingAbility === a.ability_id) {
              const definition: AbilityDefinition = a.abilities.definition ?? { version: 1, effects: [defaultEffect(a.abilities.tipo_efeito as EffectKind)] }
              return (
                <AbilityBuilder key={a.ability_id}
                  initial={{ name: a.abilities.name, description: a.abilities.description ?? '', tier: a.abilities.type as AbilityTier, level: a.level, definition, icon: a.abilities.icon ?? null }}
                  onAdd={(value) => editAbility(a.ability_id, value)}
                  onCancel={() => setEditingAbility(null)}
                />
              )
            }
            return (
              <GlowCard key={a.ability_id} contentClassName="p-5">
                <div className="flex items-start gap-3">
                  <GameIcon icon={a.abilities.icon} element={abilityElement(a.abilities.definition)} kind={a.abilities.definition?.effects[0]?.kind ?? a.abilities.tipo_efeito} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-title font-semibold leading-tight text-neutral-100">{a.abilities.name}</p>
                      <span className="shrink-0 font-body text-xs text-neutral-500">Nv. {a.level}</span>
                    </div>
                    <div className="mt-1"><Badge label={tierMeta.label} color={tierMeta.color} /></div>
                  </div>
                </div>
                <div className="mt-2.5"><EffectChips definition={a.abilities.definition} fallbackKind={a.abilities.tipo_efeito} /></div>
                <AbilityCombatStatus abilityId={a.ability_id} ability={a.abilities} canEdit onChanged={load} />
                {a.abilities.description && (
                  <p className="mt-2 whitespace-pre-line font-body text-sm text-neutral-500 leading-relaxed"><TextoNegrito texto={a.abilities.description ?? ''} /></p>
                )}
                <div className="mt-3 flex items-center gap-4">
                  <button onClick={() => setEditingAbility(a.ability_id)} className="font-body text-[12px] text-neutral-500 transition-colors duration-300 hover:text-white">Editar</button>
                  <button
                    onClick={() => removeAbility(a.ability_id)}
                    className="flex items-center gap-1 font-body text-[12px] text-neutral-400 transition-colors duration-300 hover:text-red-400"
                  >
                    <Trash2 size={11} strokeWidth={1.75} /> Remover
                  </button>
                </div>
              </GlowCard>
            )
          })}
          <AbilityBuilder onAdd={addAbility} />
        </div>
      </Reveal>

      <Reveal delay={210} className="mb-4 mt-10 border-t border-neutral-900 pt-6">
        <h2 className="font-title font-semibold text-xl text-neutral-100">Instanciar em combate</h2>
        <p className="mt-1 font-body text-sm text-neutral-500">Cria uma cópia rastreável deste inimigo pra usar numa luta.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={instanceLabel}
            onChange={(e) => setInstanceLabel(e.target.value)}
            placeholder="rótulo (opcional, ex: Bruxa Elite #2)"
            className={`${inputClass} max-w-xs`}
          />
          <button onClick={instantiate} className="shrink-0 rounded bg-white px-4 py-2 font-body text-sm font-semibold text-neutral-950">
            Instanciar
          </button>
        </div>
      </Reveal>
    </div>
  )
}
