import AbilityBuilder, { type AbilityInput } from '@/components/AbilityBuilder'
import { saveAbility, updateAbility } from '@/lib/saveAbility'
import { GameIcon, abilityElement } from '@/lib/abilityIcons'
import IconPicker from '@/components/IconPicker'
import EffectChips from '@/components/EffectChips'
import { describeBonuses, describeTraitBonuses, ITEM_QUALITIES, ITEM_TRAITS, qualityMeta, totalBonuses, type ItemQualityId, type ItemTraitId } from '@/lib/items'
import { conditionsForElement, dotBonusForQuality, particleForElement, particleStep, standardConditions, type ConditionEntry, type ConditionId } from '@/lib/conditions'
import AbilityCombatStatus from '@/components/AbilityCombatStatus'
import { ABILITY_ELEMENTS, ATTRIBUTES, defaultEffect, isAbilityReady, type AbilityDefinition, type EffectKind } from '@/lib/abilityDefinition'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  UserRound,
  Camera,
  Swords,
  Shield,
  Footprints,
  Brain,
  Handshake,
  RotateCcw,
  Shirt,
  Sparkle,
  Backpack,
  Plus,
  X,
  Pencil,
  Trash2,
  ChevronUp,
  ChevronDown,
  CreditCard,
  KeyRound,
  LogOut,
} from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import GlowCard from '@/components/GlowCard'
import DadosPanel from '@/components/DadosPanel'
import ImageCropModal from '@/components/ImageCropModal'
import { ELEMENTS, CLASSES, GRADIENT_COLORS } from '@/lib/gameData'
import {
  MAX_LEVEL,
  calculateEpMax,
  calculateHpMax,
  energyCost,
  type AbilityTier,
  type TipoEfeito,
} from '@/lib/diceEngine'

const TRAITS_META = [
  { key: 'attack' as const, label: 'Ataque', icon: Swords },
  { key: 'resistance' as const, label: 'Resistência', icon: Shield },
  { key: 'agility' as const, label: 'Agilidade', icon: Footprints },
  { key: 'intellect' as const, label: 'Intelecto', icon: Brain },
  { key: 'charisma' as const, label: 'Carisma', icon: Handshake },
]

const ABILITY_TIERS = [
  { id: 'comum', label: 'Comum', color: '#9ca3af' },
  { id: 'especial', label: 'Especial', color: '#818cf8' },
  { id: 'suprema', label: 'Suprema', color: '#f472b6' },
] as const

const TABS = [
  { id: 'status', label: 'Status' },
  { id: 'habilidades', label: 'Habilidades' },
  { id: 'dados', label: 'Dados' },
  { id: 'pericias', label: 'Perícias' },
  { id: 'equipamento', label: 'Equipamento' },
  { id: 'lore', label: 'Lore' },
] as const
type TabId = (typeof TABS)[number]['id']

const TIPO_EFEITO_META: { id: TipoEfeito; label: string; color: string }[] = [
  { id: 'dano', label: 'Dano', color: '#dc2626' },
  { id: 'cura', label: 'Cura', color: '#22c55e' },
  { id: 'escudo', label: 'Escudo', color: '#5227FF' },
]

const EQUIPMENT_SLOTS = [
  { id: 'armadura' as const, label: 'Vestimenta', icon: Shirt },
  { id: 'item_classe' as const, label: 'Item de Classe', icon: Sparkle },
  { id: 'arma' as const, label: 'Arma', icon: Swords },
]

type CharacterRow = {
  id: string
  user_id: string | null
  name: string
  title: string | null
  class_id: string | null
  element_id: string | null
  level: number
  xp_progress: number
  portrait_url: string | null
  // 3.5: arte da cinemática da ultimate no VTT (patch 31). Só o mestre envia.
  ult_image_url?: string | null
  cutin_images?: string[] | null
  hp_base: number
  hp_current: number
  ep_base: number
  ep_current: number
  credits: number
  cifras: number
  lore: string | null
  attack: number
  resistance: number
  agility: number
  intellect: number
  charisma: number
  classes: { name: string } | null
  elements: { name: string } | null
}

type AbilityRow = {
  ability_id: string
  level: number
  abilities: { name: string; description: string | null; type: string; tipo_efeito: string; definition?: AbilityDefinition | null; combat_enabled?: boolean | null; icon?: string | null }
}

type SkillRow = {
  skill_id: string
  skills_passive: { name: string; description: string | null }
}

type EquipmentRow = {
  id: string
  item_id: string
  slot: 'armadura' | 'item_classe' | 'arma' | 'bolsa'
  items: { id: string; name: string; category: string; definition?: unknown; icon?: string | null } | null
}

const inputClass =
  'w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 font-body text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none'

function CategoryTag({ id, label, color }: { id: string; label: string; color: string }) {
  return (
    <span
      key={id}
      className="inline-flex items-center rounded-full border px-2 py-0.5 font-body text-[12px] uppercase tracking-wide"
      style={{ borderColor: color, color }}
    >
      {label}
    </span>
  )
}

function StatSlider({
  label,
  current,
  base,
  accent,
  onChange,
  onCommit,
  onRestore,
}: {
  label: string
  current: number
  base: number
  accent: string
  onChange: (value: number) => void
  onCommit: () => void
  onRestore: () => void
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-body text-xs uppercase tracking-wide text-neutral-500">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-title font-semibold text-neutral-200">
            {current} <span className="text-neutral-400">/ {base}</span>
          </span>
          <button onClick={onRestore} aria-label={`Restaurar ${label}`} className="text-neutral-400 transition-colors duration-300 hover:text-white">
            <RotateCcw size={20} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      <input
        type="range"
        aria-label={label}
        min={0}
        max={base}
        value={Math.min(current, base)}
        onChange={(e) => onChange(Number(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        onKeyUp={onCommit}
        className="h-8 w-full cursor-pointer"
        style={{ accentColor: accent }}
      />
    </div>
  )
}

export default function MinhaFicha() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isMestre, session, loading: authLoading, signOut } = useAuth()

  const [character, setCharacter] = useState<CharacterRow | null | undefined>(undefined)
  const [abilities, setAbilities] = useState<AbilityRow[]>([])
  const [skills, setSkills] = useState<SkillRow[]>([])
  const [equipment, setEquipment] = useState<EquipmentRow[]>([])
  const [activeTab, setActiveTab] = useState<TabId>('status')

  const canEdit = isMestre
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pendingPortraitFile, setPendingPortraitFile] = useState<File | null>(null)
  const [hasActiveBattle, setHasActiveBattle] = useState(false)
  const [showNoBattleHint, setShowNoBattleHint] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Habilidades só são usadas na mesa de combate (VTT), com combate ativo.
  const [combatActive, setCombatActive] = useState(false)
  useEffect(() => {
    let active = true
    supabase.from('battle_sessions').select('id').eq('status', 'active').limit(1)
      .then(({ data }) => { if (active) setCombatActive(!!data?.length) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    async function checkBattle() {
      const { data } = await supabase.from('battle_sessions').select('id').eq('status', 'active').limit(1).maybeSingle()
      setHasActiveBattle(!!data)
    }
    checkBattle()
    const channel = supabase
      .channel('ficha-battle-watch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'battle_sessions' }, () => checkBattle())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  async function loadCharacter() {
    let query = supabase.from('characters').select('*, classes(name), elements(name)')
    if (id) {
      query = query.eq('id', id)
    } else if (session) {
      query = query.eq('user_id', session.user.id).eq('status', 'active')
    } else {
      setCharacter(null)
      return
    }
    const { data } = await query.maybeSingle()
    setCharacter((data as CharacterRow | null) ?? null)
    if (!data) return

    const [{ data: abilityRows }, { data: skillRows }, { data: equipRows }] = await Promise.all([
      supabase.from('character_abilities').select('ability_id, level, abilities(name, description, type, tipo_efeito, definition, combat_enabled, icon)').eq('character_id', data.id),
      supabase.from('character_skills_passive').select('skill_id, skills_passive(name, description)').eq('character_id', data.id),
      supabase.from('character_equipment').select('id, item_id, slot, items(id, name, category, definition, icon)').eq('character_id', data.id),
    ])
    setAbilities((abilityRows as unknown as AbilityRow[]) ?? [])
    setSkills((skillRows as unknown as SkillRow[]) ?? [])
    setEquipment((equipRows as unknown as EquipmentRow[]) ?? [])
  }

  useEffect(() => {
    if (authLoading) return
    loadCharacter()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, authLoading, session?.user.id])

  if (authLoading || character === undefined) return null
  if (!character) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <p className="font-title font-semibold text-xl text-neutral-200">Nenhuma ficha encontrada.</p>
        {isMestre && !id && (
          <Link to="/player/minha-ficha/criar" className="mt-4 inline-block font-body text-sm text-neutral-400 hover:text-white">
            Criar minha ficha →
          </Link>
        )}
      </div>
    )
  }

  const element = ELEMENTS.find((el) => el.name === character.elements?.name)
  const elementGradient = element?.gradient ?? [GRADIENT_COLORS[0], GRADIENT_COLORS[2]]
  const classEntry = CLASSES.find((c) => c.name === character.classes?.name)

  const canAct = isMestre || session?.user.id === character.user_id
  const hpMax = calculateHpMax({ resistance: character.resistance, level: character.level })
  const epMax = calculateEpMax({ intellect: character.intellect, level: character.level })

  const equipmentBonuses = totalBonuses(equipment)
  const equipmentBonusText = describeTraitBonuses(equipmentBonuses)
  const effectiveTraits = {
    attack: character.attack + equipmentBonuses.attack,
    resistance: character.resistance + equipmentBonuses.resistance,
    agility: character.agility + equipmentBonuses.agility,
    intellect: character.intellect + equipmentBonuses.intellect,
    charisma: character.charisma + equipmentBonuses.charisma,
  }

  async function persist(patch: Partial<CharacterRow>) {
    setCharacter((prev) => (prev ? { ...prev, ...patch } : prev))
    const { error } = await supabase.from('characters').update(patch).eq('id', character!.id)
    if (error) {
      // A tela já mostrou o valor novo: recarrega para não exibir o que não foi salvo.
      setSaveError('Não foi possível salvar a última alteração.')
      loadCharacter()
    } else {
      setSaveError(null)
    }
  }

  function handlePortraitChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPendingPortraitFile(file)
  }

  async function adjustTrait(key: 'attack' | 'resistance' | 'agility' | 'intellect' | 'charisma', delta: number) {
    const next = Math.max(0, character![key] + delta)
    persist({ [key]: next } as Partial<CharacterRow>)
  }

  async function handleDeleteFicha() {
    const { error } = await supabase.rpc('delete_character_with_login', { p_character_id: character!.id })
    if (error) { setSaveError('Não foi possível excluir a ficha.'); return }
    navigate(character!.user_id === null ? '/player/mestre/npcs' : '/player/mestre')
  }

  async function addAbility(value: AbilityInput) {
    await saveAbility('character', character!.id, value)
    await loadCharacter()
  }

  async function removeAbility(abilityId: string) {
    await supabase.from('character_abilities').delete().eq('character_id', character!.id).eq('ability_id', abilityId)
    setAbilities((prev) => prev.filter((a) => a.ability_id !== abilityId))
  }

  async function addSkill(name: string, desc: string) {
    const { data: skill } = await supabase.from('skills_passive').insert({ name, description: desc }).select('id').single()
    if (!skill) return
    await supabase.from('character_skills_passive').insert({ character_id: character!.id, skill_id: skill.id })
    loadCharacter()
  }

  async function removeSkill(skillId: string) {
    await supabase.from('character_skills_passive').delete().eq('character_id', character!.id).eq('skill_id', skillId)
    setSkills((prev) => prev.filter((s) => s.skill_id !== skillId))
  }

  async function editAbility(abilityId: string, value: AbilityInput) {
    await updateAbility('character', character!.id, abilityId, value)
    await loadCharacter()
  }

  async function updateItem(itemId: string, v: ItemValue) {
    await supabase.from('items').update({ name: v.name, category: v.quality, icon: v.icon, definition: { quality: v.quality, traits: v.traits, element: v.element, condicoes: v.condicoes, particulas: v.particulas } }).eq('id', itemId)
    loadCharacter()
  }

  async function addEquipment(slot: EquipmentRow['slot'], v: ItemValue) {
    const { name, quality, traits, element, condicoes, particulas, icon } = v
    const { data: item } = await supabase.from('items').insert({ name, category: quality, slot, icon, definition: { quality, traits, element, condicoes, particulas } }).select('id').single()
    if (!item) return
    await supabase.from('character_equipment').insert({ character_id: character!.id, item_id: item.id, slot, quantity: 1 })
    loadCharacter()
  }

  async function removeEquipment(rowId: string) {
    await supabase.from('character_equipment').delete().eq('id', rowId)
    setEquipment((prev) => prev.filter((e) => e.id !== rowId))
  }

  return (
    <div className="character-sheet mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      {pendingPortraitFile && (
        <ImageCropModal
          file={pendingPortraitFile}
          onCancel={() => setPendingPortraitFile(null)}
          onConfirm={(dataUrl) => {
            persist({ portrait_url: dataUrl })
            setPendingPortraitFile(null)
          }}
        />
      )}

      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id="ficha-element-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={elementGradient[0]} />
            <stop offset="100%" stopColor={elementGradient[1]} />
          </linearGradient>
        </defs>
      </svg>

      <Reveal trigger="mount" className="flex flex-wrap items-center justify-between gap-2">
        {canEdit ? (
          <Link to={character.user_id === null ? '/player/mestre/npcs' : '/player/mestre/elementalistas'} className="font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-white">
            ← {character.user_id === null ? 'Personagens do Mundo' : 'Todas as fichas'}
          </Link>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-4">
          <div className="relative">
            {hasActiveBattle ? (
              <Link
                to="/player/vtt"
                className="flex items-center gap-1.5 font-body text-xs font-semibold text-white transition-transform duration-300 hover:scale-105"
              >
                <Swords size={14} strokeWidth={1.75} style={{ filter: 'drop-shadow(0 0 4px rgba(255,255,255,0.65))' }} />
                Combate
              </Link>
            ) : (
              <button
                onClick={() => {
                  setShowNoBattleHint(true)
                  setTimeout(() => setShowNoBattleHint(false), 2200)
                }}
                className="flex cursor-not-allowed items-center gap-1.5 font-body text-xs text-neutral-500"
              >
                <Swords size={14} strokeWidth={1.75} />
                Combate
              </button>
            )}
            {showNoBattleHint && (
              <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded border border-neutral-800 bg-neutral-950 px-3 py-2 font-body text-[12px] text-neutral-300 shadow-lg">
                Nenhum combate acontecendo no momento.
              </div>
            )}
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-1.5 font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-white"
          >
            <LogOut size={14} strokeWidth={1.75} />
            Sair
          </button>
        </div>
      </Reveal>

      {saveError && <p role="alert" className="mt-3 font-body text-sm text-red-400">{saveError}</p>}

      <HeaderCard
        character={character}
        canEdit={canEdit}
        onSave={persist}
        fileInputRef={fileInputRef}
        onPortraitChange={handlePortraitChange}
        element={element}
        classEntry={classEntry}
      />

      {canEdit && <CutinEditor images={character.cutin_images ?? []} selected={character.ult_image_url ?? null} onSave={(patch) => persist(patch)} />}

      <Reveal trigger="mount" delay={120} className="mt-4">
        <GlowCard contentClassName="grid gap-3 p-4 sm:grid-cols-2 sm:gap-6 sm:p-5">
          <StatSlider
            label="Pontos de Vida"
            current={character.hp_current}
            base={hpMax}
            accent="#dc2626"
            onChange={(v) => setCharacter((c) => (c ? { ...c, hp_current: v } : c))}
            onCommit={() => persist({ hp_current: character.hp_current })}
            onRestore={() => persist({ hp_current: hpMax })}
          />
          <StatSlider
            label="Pontos de Energia"
            current={character.ep_current}
            base={epMax}
            accent="#5227FF"
            onChange={(v) => setCharacter((c) => (c ? { ...c, ep_current: v } : c))}
            onCommit={() => persist({ ep_current: character.ep_current })}
            onRestore={() => persist({ ep_current: epMax })}
          />
        </GlowCard>
      </Reveal>

      <Reveal trigger="mount" delay={30} className="mt-3 grid grid-cols-2 gap-3">
        <CurrencyEditor icon={CreditCard} color="#3b82f6" label="Créditos" value={character.credits} canEdit={canEdit} onSave={(v) => persist({ credits: v })} />
        <CurrencyEditor icon={KeyRound} color="#d4af37" label="Cifras" value={character.cifras} canEdit={canEdit} onSave={(v) => persist({ cifras: v })} />
      </Reveal>

      <Reveal trigger="mount" delay={130} className="mt-5">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full min-w-0">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-neutral-700 bg-neutral-900/80 p-1 sm:grid-cols-6">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)} aria-pressed={activeTab === t.id}
                  className={`min-h-11 rounded-lg px-2 py-2 font-body text-sm font-semibold transition-colors duration-300 ${
                    activeTab === t.id ? 'bg-white text-neutral-950' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {activeTab === 'status' && (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {TRAITS_META.map((trait) => (
              <GlowCard key={trait.key} contentClassName="p-4 text-center">
                <trait.icon size={20} strokeWidth={1.5} className="mx-auto text-neutral-400" />
                <div className="mt-2 flex flex-col items-center justify-center gap-2">
                  <p className="font-title font-bold text-xl text-neutral-100">
                    {character[trait.key]}
                    {equipmentBonuses[trait.key] > 0 && (
                      <span className="ml-1 align-middle font-body text-sm text-emerald-400">+{equipmentBonuses[trait.key]}</span>
                    )}
                  </p>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => adjustTrait(trait.key, 1)}
                        aria-label={`Aumentar ${trait.label}`}
                        className="text-neutral-400 transition-colors duration-300 hover:text-white"
                      >
                        <ChevronUp size={20} strokeWidth={2} />
                      </button>
                      <button
                        onClick={() => adjustTrait(trait.key, -1)}
                        aria-label={`Diminuir ${trait.label}`}
                        className="text-neutral-400 transition-colors duration-300 hover:text-white"
                      >
                        <ChevronDown size={20} strokeWidth={2} />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2 break-words font-body text-sm text-neutral-300">{trait.label}</p>
              </GlowCard>
            ))}
          </div>
        )}

        {activeTab === 'habilidades' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {abilities.map((a) => (
              <AbilityCard
                key={a.ability_id}
                row={a}
                character={character}
                epMax={epMax}
                canEdit={canEdit}
                showCombatLink={canAct && combatActive}
                onRemove={() => removeAbility(a.ability_id)}
                onEdit={(value) => editAbility(a.ability_id, value)}
                onChanged={loadCharacter}
              />
            ))}
            {canEdit && <AbilityBuilder onAdd={addAbility} />}
            {!canEdit && abilities.length === 0 && (
              <p className="font-body text-sm text-neutral-400">Nenhuma habilidade registrada ainda.</p>
            )}
          </div>
        )}

        {activeTab === 'dados' && (
          <div className="mt-4 flex flex-col gap-8">
            {canAct ? (
              <DadosPanel traits={effectiveTraits} actorName={character.name} source={character.user_id ? 'player' : 'npc'} characterId={character.id} />
            ) : (
              <p className="font-body text-sm text-neutral-400">Você não tem permissão pra rolar dados nessa ficha.</p>
            )}
            {equipmentBonusText && <p className="font-body text-xs text-emerald-400">Bônus de item: {equipmentBonusText}</p>}
          </div>
        )}

        {activeTab === 'pericias' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {skills.map((s) => (
              <GlowCard key={s.skill_id} contentClassName="p-5">
                <p className="font-title font-semibold text-neutral-100">{s.skills_passive.name}</p>
                <p className="mt-1.5 font-body text-sm text-neutral-500 leading-relaxed">{s.skills_passive.description}</p>
                {canEdit && (
                  <button
                    onClick={() => removeSkill(s.skill_id)}
                    className="mt-3 flex items-center gap-1 font-body text-[12px] text-neutral-400 transition-colors duration-300 hover:text-red-400"
                  >
                    <Trash2 size={11} strokeWidth={1.75} /> Remover
                  </button>
                )}
              </GlowCard>
            ))}
            {canEdit && <AddSkillCard onAdd={addSkill} />}
            {!canEdit && skills.length === 0 && <p className="font-body text-sm text-neutral-400">Nenhuma perícia registrada ainda.</p>}
          </div>
        )}

        {activeTab === 'equipamento' && (
          <div className="mt-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {EQUIPMENT_SLOTS.map((slotMeta) => {
                const row = equipment.find((e) => e.slot === slotMeta.id)
                return (
                  <EquipmentSlotCard
                    key={slotMeta.id}
                    slot={slotMeta.id}
                    label={slotMeta.label}
                    icon={slotMeta.icon}
                    item={row?.items ?? null}
                    canEdit={canEdit}
                    onAdd={(value) => addEquipment(slotMeta.id, value)}
                    onUpdate={updateItem}
                    onRemove={() => row && removeEquipment(row.id)}
                  />
                )
              })}
            </div>

            <div className="mt-8 border-t border-neutral-800 pt-6">
              <InventorySection
                items={equipment.filter((e) => e.slot === 'bolsa')}
                canEdit={canEdit}
                onAdd={(value) => addEquipment('bolsa', value)}
                onUpdate={updateItem}
                onRemove={removeEquipment}
              />
            </div>
          </div>
        )}
        {activeTab === 'lore' && (
          <LoreTab character={character} canEdit={canAct} onSave={(v) => persist({ lore: v })} />
        )}
      </Reveal>

      {canEdit && (
        <Reveal trigger="mount" delay={170} className="mt-16 border-t border-neutral-900 pt-6">
          <DeleteFichaButton onDelete={handleDeleteFicha} />
        </Reveal>
      )}
    </div>
  )
}

function LoreTab({ character, canEdit, onSave }: { character: CharacterRow; canEdit: boolean; onSave: (value: string) => Promise<void> | void }) {
  // 3.0: salva sozinho (1,5 s depois de parar de digitar, ao sair da aba e ao fechar a página).
  const [draft, setDraft] = useState(character.lore ?? '')
  const [status, setStatus] = useState<'idle' | 'pending' | 'saving' | 'saved'>('idle')
  const saved = useRef(character.lore ?? '')
  const latest = useRef(draft)
  latest.current = draft
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // onSave chega como função nova a cada render: guardada numa ref para o flush ser estável.
  const saveRef = useRef(onSave)
  saveRef.current = onSave

  // Só reinicia o rascunho ao trocar de ficha (não a cada salvamento, para não engolir o que está sendo digitado).
  useEffect(() => {
    setDraft(character.lore ?? '')
    saved.current = character.lore ?? ''
    setStatus('idle')
  }, [character.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    const value = latest.current
    if (!canEdit || value === saved.current) return
    saved.current = value
    setStatus('saving')
    await saveRef.current(value)
    setStatus(latest.current === value ? 'saved' : 'pending')
  }, [canEdit])

  useEffect(() => {
    if (!canEdit || draft === saved.current) return
    setStatus('pending')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void flush() }, 1500)
  }, [draft, canEdit, flush])

  // Sair da aba/página ou esconder o app: salva o que ficou.
  useEffect(() => {
    const onHide = () => { void flush() }
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onHide)
      void flush()
    }
  }, [flush])

  return (
    <div className="mt-4">
      <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { void flush() }}
          disabled={!canEdit}
          rows={16}
          spellCheck={false}
          placeholder="Escreva a historia do seu personagem..."
          className="w-full resize-y rounded-lg border border-neutral-800 bg-neutral-950/80 px-4 py-3 font-body text-base leading-relaxed text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none disabled:opacity-70"
        />
        {canEdit ? (
          <p className="mt-2 text-right font-body text-xs text-neutral-500" aria-live="polite">
            {status === 'saving' ? 'Salvando…' : status === 'pending' ? 'Alterações serão salvas automaticamente…' : status === 'saved' ? 'Salvo automaticamente' : 'A lore é salva automaticamente.'}
          </p>
        ) : (
          <p className="mt-2 font-body text-xs text-neutral-400">Somente o dono da ficha ou o mestre editam a lore.</p>
        )}
      </div>
    </div>
  )
}

function CurrencyEditor({
  icon: Icon,
  color,
  label,
  value,
  canEdit,
  onSave,
}: {
  icon: typeof CreditCard
  color: string
  label: string
  value: number
  canEdit: boolean
  onSave: (v: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(value))

  return (
    <div className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-900/60 px-3 py-2">
      <div className="flex items-center gap-2 text-sm text-neutral-400"><Icon size={18} className="shrink-0" style={{ color }} /><span>{label}</span></div>
      {editing ? <div className="mt-1 flex flex-wrap gap-2">
        <input type="number" aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} className={inputClass} autoFocus />
        <button onClick={() => { onSave(Number(draft) || 0); setEditing(false) }} className="rounded border border-neutral-600 px-2 text-sm">Salvar</button>
        <button onClick={() => setEditing(false)} className="text-sm text-neutral-400">Cancelar</button>
      </div> : canEdit ? <button onClick={() => { setDraft(String(value)); setEditing(true) }} aria-label={"Editar " + label} className="mt-1 flex w-full min-w-0 items-center justify-between gap-2 text-left">
        <span className="break-all font-title text-lg tabular-nums">{value.toLocaleString("pt-BR")}</span><Pencil size={16} className="shrink-0 text-neutral-400" />
      </button> : <p className="mt-1 break-all font-title text-lg tabular-nums">{value.toLocaleString("pt-BR")}</p>}
    </div>
  )
}

function AbilityCard({
  row,
  character,
  epMax,
  canEdit,
  showCombatLink,
  onRemove,
  onEdit,
  onChanged,
}: {
  row: AbilityRow
  character: CharacterRow
  epMax: number
  canEdit: boolean
  /** Combate ativo e a ficha é do usuário (ou do mestre): aponta para a mesa. */
  showCombatLink: boolean
  onRemove: () => void
  onEdit: (value: AbilityInput) => Promise<void>
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const tier = ABILITY_TIERS.find((t) => t.id === row.abilities.type) ?? ABILITY_TIERS[0]
  const tipoEfeito = (row.abilities.tipo_efeito ?? 'dano') as TipoEfeito
  const efeitoMeta = TIPO_EFEITO_META.find((e) => e.id === tipoEfeito) ?? TIPO_EFEITO_META[0]
  const cost = energyCost(row.abilities.type as AbilityTier, epMax)
  const insufficientEnergy = character.ep_current < cost

  const kind = row.abilities.definition?.effects[0]?.kind ?? efeitoMeta.id

  if (editing) {
    const definition: AbilityDefinition = row.abilities.definition ?? { version: 1, effects: [defaultEffect(tipoEfeito as EffectKind)] }
    return (
      <AbilityBuilder
        initial={{ name: row.abilities.name, description: row.abilities.description ?? '', tier: row.abilities.type as AbilityTier, level: row.level, definition, icon: row.abilities.icon ?? null }}
        onAdd={onEdit}
        onCancel={() => setEditing(false)}
      />
    )
  }

  return (
    <GlowCard contentClassName="p-5">
      <div className="flex items-start gap-3">
        <GameIcon icon={row.abilities.icon} element={abilityElement(row.abilities.definition)} kind={kind} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-title font-semibold leading-tight text-neutral-100">{row.abilities.name}</p>
            <span className="shrink-0 font-body text-xs text-neutral-500">Nv. {row.level}</span>
          </div>
          <div className="mt-1"><CategoryTag id={tier.id} label={tier.label} color={tier.color} /></div>
        </div>
      </div>
      <div className="mt-2.5"><EffectChips definition={row.abilities.definition} fallbackKind={tipoEfeito} /></div>
      <AbilityCombatStatus abilityId={row.ability_id} ability={row.abilities} canEdit={canEdit} onChanged={onChanged} />
      <p className="mt-2 font-body text-sm text-neutral-500 leading-relaxed">{row.abilities.description}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-3 font-body text-[12px]">
        <span className="text-neutral-500">Custo: {cost} PE</span>
        {insufficientEnergy && <span className="text-red-400">Energia insuficiente</span>}
        {showCombatLink && isAbilityReady(row.abilities) && (
          <Link to="/player/vtt" className="ml-auto text-violet-300 transition-colors hover:text-white">
            Usar na mesa de combate →
          </Link>
        )}
      </div>

      {canEdit && (
        <div className="mt-3 flex items-center gap-4">
          <button onClick={() => setEditing(true)} className="flex items-center gap-1 font-body text-[12px] text-neutral-500 transition-colors duration-300 hover:text-white">
            <Pencil size={11} strokeWidth={1.75} /> Editar
          </button>
          <button onClick={onRemove} className="flex items-center gap-1 font-body text-[12px] text-neutral-400 transition-colors duration-300 hover:text-red-400">
            <Trash2 size={11} strokeWidth={1.75} /> Remover
          </button>
        </div>
      )}
    </GlowCard>
  )
}

function HeaderCard({
  character,
  canEdit,
  onSave,
  fileInputRef,
  onPortraitChange,
  element,
  classEntry,
}: {
  character: CharacterRow
  canEdit: boolean
  onSave: (patch: Partial<CharacterRow>) => void
  fileInputRef: React.RefObject<HTMLInputElement>
  onPortraitChange: (e: ChangeEvent<HTMLInputElement>) => void
  element: (typeof ELEMENTS)[number] | undefined
  classEntry: (typeof CLASSES)[number] | undefined
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(character.name)
  const [title, setTitle] = useState(character.title ?? '')
  const [xpDraft, setXpDraft] = useState(character.xp_progress)

  useEffect(() => {
    setXpDraft(character.xp_progress)
  }, [character.xp_progress])

  function save() {
    onSave({ name: name.trim() || character.name, title: title.trim() || null })
    setEditing(false)
  }

  return (
    <Reveal trigger="mount" delay={60} className="mt-3">
      <GlowCard contentClassName="p-4 sm:p-6">
        <div className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-4 sm:grid-cols-[96px_minmax(0,1fr)]">
          <div className="relative h-16 w-16 sm:h-24 sm:w-24">
            <div className="h-full w-full overflow-hidden rounded-2xl border border-neutral-600 bg-neutral-900">
              {character.portrait_url ? <img src={character.portrait_url} alt={character.name} className="h-full w-full object-cover" />
              : <div className="flex h-full items-center justify-center"><UserRound size={32} className="text-neutral-400" /></div>}
            </div>
            {canEdit && <>
              <button onClick={() => fileInputRef.current?.click()} aria-label="Alterar foto do personagem" className="absolute -bottom-3 -right-2 flex items-center justify-center rounded-full border border-neutral-600 bg-neutral-900 text-white"><Camera size={18} /></button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={onPortraitChange} className="hidden" />
            </>}
          </div>
          <div className="min-w-0">
            {editing ? <div className="flex flex-col gap-2">
              <input aria-label="Nome do personagem" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
              <input aria-label="Título do personagem" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
              <div className="flex flex-wrap gap-2">
                <button onClick={save} className="rounded bg-white px-3 text-neutral-950">Salvar</button>
                <button onClick={() => setEditing(false)} className="rounded border border-neutral-600 px-3">Cancelar</button>
              </div>
            </div> : <>
              <h1 className="break-words font-title text-2xl font-bold leading-tight text-neutral-100 sm:text-3xl">{character.name}</h1>
              {character.title && <p className="mt-2 break-words text-sm leading-relaxed text-neutral-300">{character.title}</p>}
              {canEdit && <button onClick={() => setEditing(true)} className="mt-1 inline-flex items-center gap-2 text-sm text-neutral-300"><Pencil size={16} /> Editar</button>}
            </>}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          {element && <span className="inline-flex items-center gap-2"><element.icon size={22} style={{ stroke: "url(#ficha-element-gradient)" }} />{element.name}</span>}
          {classEntry && <span className="inline-flex items-center gap-2"><classEntry.icon size={20} className="text-neutral-300" />{classEntry.name}</span>}
        </div>
        <div className="mt-3 border-t border-neutral-800 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="character-xp" className="text-sm text-neutral-300">Nível {character.level} · XP {xpDraft}%</label>
            {canEdit && <div className="flex items-center gap-2">
              <button onClick={() => onSave({ level: Math.max(1, character.level - 1) })} aria-label="Diminuir nível" className="flex items-center justify-center rounded border border-neutral-700"><ChevronDown size={20} /></button>
              <button onClick={() => onSave({ level: Math.min(MAX_LEVEL, character.level + 1) })} aria-label="Aumentar nível" className="flex items-center justify-center rounded border border-neutral-700"><ChevronUp size={20} /></button>
            </div>}
          </div>
          {canEdit ? <input id="character-xp" type="range" min={0} max={100} value={xpDraft}
            onChange={(e) => setXpDraft(Number(e.target.value))}
            onMouseUp={() => onSave({ xp_progress: xpDraft })}
            onTouchEnd={() => onSave({ xp_progress: xpDraft })}
            onKeyUp={() => onSave({ xp_progress: xpDraft })}
            className="h-8 w-full accent-violet-400" />
          : <progress id="character-xp" max={100} value={xpDraft} className="mt-2 h-2 w-full accent-violet-400" />}
        </div>
      </GlowCard>
    </Reveal>
  )
}

function AddSkillCard({ onAdd }: { onAdd: (name: string, desc: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex min-h-[100px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-800 font-body text-sm text-neutral-500 transition-colors duration-300 hover:border-neutral-600 hover:text-white"
      >
        <Plus size={16} strokeWidth={2} />
        Adicionar perícia
      </button>
    )
  }

  function submit() {
    if (!name.trim()) return
    onAdd(name.trim(), desc.trim())
    setName('')
    setDesc('')
    setOpen(false)
  }

  return (
    <GlowCard contentClassName="p-5">
      <div className="flex flex-col gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da perícia" className={inputClass} />
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descrição" rows={2} className={inputClass} />
        <div className="flex gap-2">
          <button onClick={submit} className="flex-1 rounded bg-white py-1.5 font-body text-xs font-semibold text-neutral-950">Salvar</button>
          <button onClick={() => setOpen(false)} className="rounded border border-neutral-700 px-2.5 py-1.5 font-body text-xs text-neutral-400">Cancelar</button>
        </div>
      </div>
    </GlowCard>
  )
}

/** Resumo curto do efeito por turno da condição, já com o bônus da qualidade da arma. */
function conditionPreview(entry: ConditionEntry, bonus: number): string {
  if (entry.perTurnPctHp != null) return `${Math.round((entry.perTurnPctHp + bonus) * 100)}% do PV`
  if (entry.attribute && entry.perTurnAmount) return `${ATTRIBUTES[entry.attribute]} ${entry.perTurnAmount > 0 ? '+' : ''}${entry.perTurnAmount}`
  return 'estado'
}

function ItemFields({
  quality,
  traits,
  element,
  condicoes,
  particulas,
  onQuality,
  onTraits,
  onElement,
  onCondicoes,
  onParticulas,
}: {
  quality: ItemQualityId
  traits: ItemTraitId[]
  element: string | null
  condicoes: ConditionId[]
  particulas: boolean
  onQuality: (value: ItemQualityId) => void
  onTraits: (value: ItemTraitId[]) => void
  onElement: (value: string | null) => void
  onCondicoes: (value: ConditionId[]) => void
  onParticulas: (value: boolean) => void
}) {
  const allSelected = traits.length === ITEM_TRAITS.length
  const dotBonus = dotBonusForQuality(quality)
  const toggleCondition = (id: ConditionId) =>
    onCondicoes(condicoes.includes(id) ? condicoes.filter((x) => x !== id) : condicoes.length >= 2 ? condicoes : [...condicoes, id])

  return (
    <div className="flex flex-col gap-2">
      <select value={quality} onChange={(e) => onQuality(e.target.value as ItemQualityId)} className={`${inputClass} py-1.5 text-xs`}>
        {ITEM_QUALITIES.map((q) => (
          <option key={q.id} value={q.id}>{q.label}</option>
        ))}
      </select>
      <div>
        <p className="font-body text-[12px] uppercase tracking-wide text-neutral-500">Afeta</p>
        <div className="mt-1 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => onTraits(allSelected ? [] : ITEM_TRAITS.map((t) => t.id))}
            aria-pressed={allSelected}
            className={`rounded-full border px-2 py-0.5 font-body text-[12px] ${allSelected ? 'border-white bg-white text-neutral-950' : 'border-neutral-700 text-neutral-400 hover:text-white'}`}
          >
            Tudo
          </button>
          {ITEM_TRAITS.map((t) => {
            const active = traits.includes(t.id)
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTraits(active ? traits.filter((x) => x !== t.id) : [...traits, t.id])}
                aria-pressed={active}
                className={`rounded-full border px-2 py-0.5 font-body text-[12px] ${active ? 'border-white bg-white text-neutral-950' : 'border-neutral-700 text-neutral-400 hover:text-white'}`}
              >
                {t.label}
              </button>
            )
          })}
        </div>
        <p className="mt-1 font-body text-[12px] text-neutral-400">Nada marcado = item sem efeito.</p>
      </div>
      <div>
        <p className="font-body text-[12px] uppercase tracking-wide text-neutral-500">Elemento</p>
        <select value={element ?? ''} onChange={(e) => onElement(e.target.value || null)} className={`${inputClass} mt-1 py-1.5 text-xs`}>
          <option value="">Sem elemento</option>
          {ABILITY_ELEMENTS.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <div>
        <p className="font-body text-[12px] uppercase tracking-wide text-neutral-500">Danos contínuos</p>
        <div className="mt-1 flex flex-col">
          {standardConditions().map((c) => (
            <label key={c.id} className="flex min-h-9 items-center gap-2 font-body text-[12px] text-neutral-300">
              <input type="checkbox" checked={condicoes.includes(c.id)} onChange={() => toggleCondition(c.id)} />
              {c.name} · {conditionPreview(c, dotBonus)}
            </label>
          ))}
          {conditionsForElement(element).map((c) => (
            <label key={c.id} className="flex min-h-9 items-center gap-2 font-body text-[12px] text-emerald-300">
              <input type="checkbox" checked={condicoes.includes(c.id)} onChange={() => toggleCondition(c.id)} />
              {c.name} · {conditionPreview(c, dotBonus)}
            </label>
          ))}
        </div>
        <p className="mt-1 font-body text-[12px] text-neutral-400">Até 2 por arma. Sem elemento, só os padrões.</p>
      </div>
      {element && (
        <div>
          <p className="font-body text-[12px] uppercase tracking-wide text-neutral-500">Partículas</p>
          <label className="mt-1 flex items-start gap-2 font-body text-[12px] text-neutral-300">
            <input type="checkbox" checked={particulas} onChange={(e) => onParticulas(e.target.checked)} className="mt-0.5" />
            <span>
              Aplica <span className="text-neutral-100">{particleForElement(element)?.name}</span> em cada habilidade de ataque
              <span className="block text-neutral-500">Quantidade pela qualidade: {particleStep(quality)} por ataque.</span>
            </span>
          </label>
        </div>
      )}
    </div>
  )
}

type ItemValue = { name: string; quality: ItemQualityId; traits: ItemTraitId[]; element: string | null; condicoes: ConditionId[]; particulas: boolean; icon: string | null }
type ItemData = { id: string; name: string; category: string; definition?: unknown; icon?: string | null }

const EMPTY_ITEM: ItemValue = { name: '', quality: 'regular', traits: [], element: null, condicoes: [], particulas: false, icon: null }

/** Valores do formulário a partir de um item salvo (para editar). */
function itemValue(item: ItemData): ItemValue {
  const d = (item.definition ?? {}) as Partial<Omit<ItemValue, 'name' | 'icon'>>
  return { name: item.name, quality: (d.quality ?? item.category) as ItemQualityId, traits: d.traits ?? [], element: d.element ?? null, condicoes: d.condicoes ?? [], particulas: !!d.particulas, icon: item.icon ?? null }
}

/** Formulário de item (criar ou editar): ícone, nome e os campos de regra. */
function ItemEditor({ initial, slot, saveLabel, onSave, onCancel }: { initial: ItemValue; slot: string; saveLabel: string; onSave: (value: ItemValue) => void; onCancel: () => void }) {
  const [v, setV] = useState<ItemValue>(initial)
  const set = (patch: Partial<ItemValue>) => setV((prev) => ({ ...prev, ...patch }))
  return (
    <div className="flex flex-col gap-3 text-left">
      <div className="flex items-center gap-2">
        <GameIcon icon={v.icon} element={v.element} slot={slot} size="sm" />
        <input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="Nome do item" className={`${inputClass} flex-1 py-1.5 text-xs`} />
      </div>
      <IconPicker value={v.icon} element={v.element} onChange={(icon) => set({ icon })} />
      <ItemFields quality={v.quality} traits={v.traits} element={v.element} condicoes={v.condicoes} particulas={v.particulas}
        onQuality={(quality) => set({ quality })} onTraits={(traits) => set({ traits })} onElement={(element) => set({ element })}
        onCondicoes={(condicoes) => set({ condicoes })} onParticulas={(particulas) => set({ particulas })} />
      <div className="flex gap-2">
        <button onClick={() => v.name.trim() && onSave({ ...v, name: v.name.trim() })} className="flex-1 rounded bg-white py-1.5 font-body text-xs font-semibold text-neutral-950">{saveLabel}</button>
        <button onClick={onCancel} className="rounded border border-neutral-700 px-2.5 py-1.5 font-body text-xs text-neutral-400">Cancelar</button>
      </div>
    </div>
  )
}

function EquipmentSlotCard({
  slot,
  label,
  icon: Icon,
  item,
  canEdit,
  onAdd,
  onUpdate,
  onRemove,
}: {
  slot: string
  label: string
  icon: typeof Shirt
  item: ItemData | null
  canEdit: boolean
  onAdd: (value: ItemValue) => void
  onUpdate: (itemId: string, value: ItemValue) => void
  onRemove: () => void
}) {
  const [mode, setMode] = useState<'view' | 'add' | 'edit'>('view')
  const meta = item ? qualityMeta(item.category) : null
  const bonusText = item ? describeBonuses(item.definition, item.category) : ''
  const element = item ? itemValue(item).element : null

  return (
    <GlowCard contentClassName="p-5 text-center">
      {item && mode === 'view'
        ? <GameIcon icon={item.icon} element={element} slot={slot} className="mx-auto" />
        : <Icon size={22} strokeWidth={1.5} className="mx-auto text-neutral-400" />}
      <p className="mt-2 font-body text-xs uppercase tracking-wide text-neutral-500">{label}</p>

      {mode !== 'view' ? (
        <div className="mt-3">
          <ItemEditor
            initial={mode === 'edit' && item ? itemValue(item) : EMPTY_ITEM}
            slot={slot}
            saveLabel="Salvar"
            onSave={(value) => { if (mode === 'edit' && item) onUpdate(item.id, value); else onAdd(value); setMode('view') }}
            onCancel={() => setMode('view')}
          />
        </div>
      ) : item ? (
        <div className="mt-2">
          {meta && <CategoryTag id={meta.id} label={meta.label} color={meta.color} />}
          <p className="mt-1.5 font-title font-semibold text-neutral-100">{item.name}</p>
          {bonusText && <p className="mt-1 font-body text-xs text-emerald-400">{bonusText}</p>}
          {canEdit && (
            <div className="mt-2 flex justify-center gap-3">
              <button onClick={() => setMode('edit')} className="font-body text-[12px] text-neutral-500 hover:text-white">Editar</button>
              <button onClick={() => setMode('add')} className="font-body text-[12px] text-neutral-500 hover:text-white">Trocar</button>
              <button onClick={onRemove} className="font-body text-[12px] text-neutral-500 hover:text-red-400">Remover</button>
            </div>
          )}
        </div>
      ) : canEdit ? (
        <button onClick={() => setMode('add')} className="mx-auto mt-2 flex items-center gap-1 font-body text-sm text-neutral-500 hover:text-white">
          <Plus size={14} strokeWidth={2} /> Adicionar item
        </button>
      ) : (
        <p className="mt-1 font-body text-sm text-neutral-400">Vazio</p>
      )}
    </GlowCard>
  )
}

function InventorySection({
  items,
  canEdit,
  onAdd,
  onUpdate,
  onRemove,
}: {
  items: EquipmentRow[]
  canEdit: boolean
  onAdd: (value: ItemValue) => void
  onUpdate: (itemId: string, value: ItemValue) => void
  onRemove: (rowId: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editingRow = items.find((r) => r.id === editingId)

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="font-title font-semibold text-xl text-neutral-100">Inventário</h2>
        {canEdit && (
          <button onClick={() => { setAdding((v) => !v); setEditingId(null) }} className="flex items-center gap-1.5 font-body text-xs text-neutral-400 hover:text-white">
            <Plus size={14} strokeWidth={2} /> Adicionar item
          </button>
        )}
      </div>

      {(adding || editingRow?.items) && (
        <div className="mt-3 rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
          <ItemEditor
            key={editingId ?? 'novo'}
            initial={editingRow?.items ? itemValue(editingRow.items) : EMPTY_ITEM}
            slot="bolsa"
            saveLabel={editingRow ? 'Salvar' : 'Adicionar'}
            onSave={(value) => { if (editingRow?.items) onUpdate(editingRow.items.id, value); else onAdd(value); setAdding(false); setEditingId(null) }}
            onCancel={() => { setAdding(false); setEditingId(null) }}
          />
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-neutral-800 p-5">
          <Backpack size={20} strokeWidth={1.5} className="text-neutral-500" />
          <p className="font-body text-sm text-neutral-400">Bolsa vazia.</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 min-[380px]:grid-cols-2 sm:grid-cols-4">
          {items.map((row) => {
            const meta = qualityMeta(row.items?.category)
            const bonusText = describeBonuses(row.items?.definition, row.items?.category)
            return (
              <div key={row.id} className="group relative rounded-lg border border-neutral-800 bg-neutral-900/40 p-3 text-center">
                {canEdit && (
                  <div className="mb-2 flex justify-end gap-1">
                    <button onClick={() => { setEditingId(row.id); setAdding(false) }} aria-label={`Editar ${row.items?.name}`} className="flex items-center justify-center rounded border border-neutral-700 p-0.5 text-neutral-400 hover:text-white">
                      <Pencil size={12} strokeWidth={2} />
                    </button>
                    <button onClick={() => onRemove(row.id)} aria-label={`Remover ${row.items?.name}`} className="flex items-center justify-center rounded border border-neutral-700 p-0.5 text-neutral-400 hover:text-red-400">
                      <X size={12} strokeWidth={2} />
                    </button>
                  </div>
                )}
                {row.items && <GameIcon icon={row.items.icon} element={itemValue(row.items).element} slot="bolsa" size="sm" className="mx-auto mb-1.5" />}
                <CategoryTag id={meta.id} label={meta.label} color={meta.color} />
                <p className="mt-1.5 font-body text-xs text-neutral-300">{row.items?.name}</p>
                {bonusText && <p className="mt-1 font-body text-[12px] text-emerald-400">{bonusText}</p>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DeleteFichaButton({ onDelete }: { onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} className="flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors duration-300 hover:text-red-400">
        <Trash2 size={13} strokeWidth={1.75} /> Excluir ficha
      </button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="font-body text-xs text-neutral-400">Excluir essa ficha de vez?</span>
      <button onClick={onDelete} className="rounded bg-red-500/90 px-3 py-1.5 font-body text-xs font-semibold text-white hover:bg-red-500">Sim, excluir</button>
      <button onClick={() => setConfirming(false)} className="rounded border border-neutral-700 px-3 py-1.5 font-body text-xs text-neutral-400 hover:text-white">Cancelar</button>
    </div>
  )
}

/** 3.5: Skill Cut-in (estilo Grand Chase). Galeria de artes do personagem; a escolhida sobe no VTT em todas as Supremas. */
function CutinEditor({ images, selected, onSave }: { images: string[]; selected: string | null; onSave: (patch: { cutin_images?: string[]; ult_image_url?: string | null }) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      // Reduz para no máximo 900 px de altura (WebP mantém a transparência).
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = reject
        i.src = URL.createObjectURL(file)
      })
      const k = Math.min(1, 900 / img.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * k)
      canvas.height = Math.round(img.height * k)
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(img.src)
      const url = canvas.toDataURL('image/webp', 0.85)
      // A primeira arte já fica escolhida.
      onSave({ cutin_images: [...images, url], ...(selected ? {} : { ult_image_url: url }) })
    } finally { setBusy(false) }
  }
  function remove(url: string) {
    onSave({ cutin_images: images.filter((u) => u !== url), ...(selected === url ? { ult_image_url: null } : {}) })
  }
  return (
    <Reveal trigger="mount" delay={90} className="mt-3">
      <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-body text-sm text-neutral-200">Skill Cut-in</p>
            <p className="font-body text-[12px] text-neutral-400">Arte que sobe na mesa quando o personagem usa uma Suprema. Toque numa arte para escolher. Use PNG sem fundo.</p>
          </div>
          <button onClick={() => inputRef.current?.click()} disabled={busy} className="shrink-0 rounded-full bg-white px-3 py-1.5 font-body text-xs font-semibold text-neutral-950 disabled:opacity-50">{busy ? 'Enviando…' : 'Adicionar'}</button>
        </div>
        {images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {images.map((url, i) => {
              const on = url === selected
              return (
                <div key={i} className="relative">
                  <button onClick={() => onSave({ ult_image_url: on ? null : url })} aria-pressed={on} aria-label={on ? 'Arte escolhida' : 'Escolher esta arte'}
                    className={'flex h-24 w-20 items-end justify-center overflow-hidden rounded-lg border-2 bg-neutral-900 transition-colors ' + (on ? 'border-amber-300' : 'border-neutral-700 hover:border-neutral-500')}>
                    <img src={url} alt="" className="h-full w-full object-contain" />
                  </button>
                  {on && <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-amber-300 px-1.5 font-body text-[11px] font-bold text-neutral-950">Em uso</span>}
                  <button onClick={() => remove(url)} aria-label="Remover arte" title="Remover arte" className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center text-neutral-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] transition-colors hover:text-red-400"><Trash2 size={14} /></button>
                </div>
              )
            })}
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" onChange={onFile} className="hidden" />
      </div>
    </Reveal>
  )
}
