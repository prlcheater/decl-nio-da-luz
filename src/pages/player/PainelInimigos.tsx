import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Trash2, Skull, UserRound } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import GlowCard from '@/components/GlowCard'
import { ENEMY_TIER_CONFIG, calculateEpMax, calculateHpMax, type EnemyTier } from '@/lib/diceEngine'
import { shieldGradient, type ShieldTipo } from '@/lib/shield'
import { BOTAO_CRIAR, FichasCarregando, SecaoCabeca } from '@/components/fichas/Secao'

const inputClass =
  'w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 font-body text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none'
const labelClass = 'mb-1.5 block font-body text-xs uppercase tracking-wide text-neutral-500'

type EnemyRow = {
  id: string
  name: string
  portrait_url: string | null
  tier: EnemyTier
  level: number
  attack: number
  resistance: number
  agility: number
  intellect: number
  charisma: number
  // 5.11: escudo (patch 48).
  shield_tipo?: ShieldTipo
  shield_elemento?: string | null
  shield_fraqueza?: string | null
  shield_max?: number
}

type InstanceRow = {
  id: string
  enemy_id: string
  label: string | null
  hp_current: number
  ep_current: number
  shield_current?: number | null
  status: 'active' | 'defeated'
}

function enemyMaxStats(enemy: EnemyRow) {
  const mult = ENEMY_TIER_CONFIG[enemy.tier].vidaMult
  return {
    hpMax: Math.round(calculateHpMax({ resistance: enemy.resistance, level: enemy.level }) * mult),
    epMax: Math.round(calculateEpMax({ intellect: enemy.intellect, level: enemy.level }) * mult),
  }
}

function EnemyCard({ enemy }: { enemy: EnemyRow }) {
  return (
    <Link to={`/player/mestre/inimigos/${enemy.id}`} className="block">
      <GlowCard contentClassName="flex items-center gap-3 p-4">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-neutral-700 bg-neutral-900">
          {enemy.portrait_url ? (
            <img src={enemy.portrait_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <UserRound size={20} strokeWidth={1.25} className="text-neutral-500" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-title font-semibold text-neutral-100">{enemy.name}</p>
          <p className="font-body text-xs uppercase tracking-wide text-neutral-500">
            {ENEMY_TIER_CONFIG[enemy.tier].label} · Nv. {enemy.level}
          </p>
        </div>
      </GlowCard>
    </Link>
  )
}

function AddEnemyCard({
  elements,
  onAdd,
  onClose,
}: {
  elements: { id: string; name: string }[]
  onAdd: (enemy: { name: string; tier: EnemyTier; level: number; element_id: string | null }) => Promise<string | null>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [tier, setTier] = useState<EnemyTier>('comum')
  const [level, setLevel] = useState(1)
  const [elementId, setElementId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!name.trim()) return
    setSubmitting(true)
    setError(null)
    const errorMessage = await onAdd({ name: name.trim(), tier, level, element_id: elementId || null })
    setSubmitting(false)
    if (errorMessage) {
      setError(errorMessage)
      return
    }
    setName('')
    setTier('comum')
    setLevel(1)
    setElementId('')
    onClose()
  }

  return (
    <GlowCard contentClassName="p-6">
      <div className="flex flex-col gap-3">
        <div>
          <label className={labelClass}>Nome do inimigo</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex: Bruxa Necrófoga" className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Tier</label>
            <select value={tier} onChange={(e) => setTier(e.target.value as EnemyTier)} className={inputClass}>
              {Object.entries(ENEMY_TIER_CONFIG).map(([id, meta]) => (
                <option key={id} value={id}>{meta.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nível</label>
            <input type="number" min={1} value={level} onChange={(e) => setLevel(Number(e.target.value))} className={inputClass} />
          </div>
        </div>
        <div>
          <label className={labelClass}>Elemento (opcional)</label>
          <select value={elementId} onChange={(e) => setElementId(e.target.value)} className={inputClass}>
            <option value="">Nenhum</option>
            {elements.map((el) => (
              <option key={el.id} value={el.id}>{el.name}</option>
            ))}
          </select>
        </div>
        <p className="font-body text-xs text-neutral-400">Retrato, traços e habilidades você define na ficha dele, depois de criar.</p>
        {error && <p className="font-body text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button onClick={submit} disabled={submitting} className="flex-1 rounded bg-white py-2 font-body text-sm font-semibold text-neutral-950 disabled:opacity-50">
            {submitting ? 'Salvando...' : 'Salvar'}
          </button>
          <button onClick={onClose} className="rounded border border-neutral-700 px-3 py-2 font-body text-sm text-neutral-400">Cancelar</button>
        </div>
      </div>
    </GlowCard>
  )
}

function InstanceCard({
  instance,
  enemy,
  onApplyDamage,
  onToggleDefeated,
  onRemove,
  onRefillShield,
}: {
  instance: InstanceRow
  enemy: EnemyRow
  onRefillShield: () => void
  onApplyDamage: (danoRecebido: number) => void
  onToggleDefeated: () => void
  onRemove: () => void
}) {
  const [dano, setDano] = useState('')
  const { hpMax, epMax } = enemyMaxStats(enemy)

  function applyDamage() {
    const value = Number(dano)
    if (!value || value <= 0) return
    onApplyDamage(value)
    setDano('')
  }

  return (
    <GlowCard contentClassName="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-title font-semibold text-neutral-100">{instance.label?.trim() || enemy.name}</p>
          <p className="text-xs text-neutral-400">ID: {instance.id.slice(0, 8)}</p>
          <p className="font-body text-xs text-neutral-500">{enemy.name} · {ENEMY_TIER_CONFIG[enemy.tier].label} · Nv. {enemy.level}</p>
        </div>
        {instance.status === 'defeated' && (
          <span className="flex items-center gap-1 font-body text-[12px] uppercase tracking-wide text-neutral-400">
            <Skull size={12} strokeWidth={1.75} /> Derrotado
          </span>
        )}
      </div>

      <p className="mt-2 font-body text-sm text-neutral-300">
        PV {instance.hp_current} <span className="text-neutral-400">/ {hpMax}</span>
        <span className="mx-2 text-neutral-500">·</span>
        PE {instance.ep_current} <span className="text-neutral-400">/ {epMax}</span>
      </p>
      {enemy.shield_tipo && enemy.shield_tipo !== 'nenhum' && (enemy.shield_max ?? 0) > 0 && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 font-body text-sm text-neutral-300">
          <span style={{ color: shieldGradient(enemy.shield_tipo, enemy.shield_elemento)[0] }}>
            {enemy.shield_tipo === 'elemental' ? 'Escudo de ' + enemy.shield_elemento : 'Escudo de energia'}
          </span>
          <span className="tabular-nums">{instance.shield_current ?? 0} <span className="text-neutral-400">/ {enemy.shield_max}</span></span>
          {(instance.shield_current ?? 0) < (enemy.shield_max ?? 0) && (
            <button onClick={onRefillShield} className="font-body text-[12px] text-neutral-500 underline-offset-2 hover:text-white hover:underline">Recarregar</button>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="number"
          min={0}
          value={dano}
          onChange={(e) => setDano(e.target.value)}
          placeholder="dano recebido"
          className={`${inputClass} w-28 py-1.5 text-xs`}
        />
        <button onClick={applyDamage} className="rounded border border-neutral-700 px-3 py-1.5 font-body text-xs text-neutral-300 hover:text-white">
          Aplicar
        </button>
        <button onClick={onToggleDefeated} className="font-body text-[12px] text-neutral-500 hover:text-white">
          {instance.status === 'defeated' ? 'Reativar' : 'Marcar derrotado'}
        </button>
        <button onClick={onRemove} className="ml-auto flex items-center gap-1 font-body text-[12px] text-neutral-400 hover:text-red-400">
          <Trash2 size={11} strokeWidth={1.75} /> Remover
        </button>
      </div>
    </GlowCard>
  )
}

/** 5.9: a seção de inimigos da página Fichas (cadastro e instâncias em jogo). */
export function SecaoInimigos() {
  const navigate = useNavigate()
  const [criando, setCriando] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [erroLista, setErroLista] = useState<string | null>(null)
  const [enemies, setEnemies] = useState<EnemyRow[]>([])
  const [instances, setInstances] = useState<InstanceRow[]>([])
  const [instanceError, setInstanceError] = useState<string | null>(null)
  const [instantiating, setInstantiating] = useState(false)
  const [elements, setElements] = useState<{ id: string; name: string }[]>([])

  async function load() {
    const [{ data: enemyRows, error: erroInimigos }, { data: instanceRows }] = await Promise.all([
      supabase.from('enemies').select('id, name, portrait_url, tier, level, attack, resistance, agility, intellect, charisma, shield_tipo, shield_elemento, shield_fraqueza, shield_max').order('name'),
      supabase.from('enemy_instances').select('*').order('created_at', { ascending: false }),
    ])
    // Sem o patch 48 (colunas de escudo) o banco recusa a lista: avisa em vez de mostrar vazia.
    setErroLista(erroInimigos ? (erroInimigos.code === '42703' ? 'Falta rodar o patch 48 no Supabase (escudos). ' : '') + erroInimigos.message : null)
    setEnemies((enemyRows as EnemyRow[]) ?? [])
    setInstances((instanceRows as InstanceRow[]) ?? [])
    setCarregado(true)
  }

  useEffect(() => {
    void load()
    supabase.from('elements').select('id, name').order('name').then(({ data }) => setElements(data ?? []))
  }, [])

  async function addEnemy(enemy: { name: string; tier: EnemyTier; level: number; element_id: string | null }): Promise<string | null> {
    const { data, error } = await supabase.from('enemies').insert(enemy).select('id').single()
    if (error || !data) return error?.message ?? 'Não foi possível criar o inimigo.'
    navigate(`/player/mestre/inimigos/${data.id}`)
    return null
  }

  async function instantiate(enemy: EnemyRow, e: FormEvent) {
    e.preventDefault()
    if (instantiating) return
    setInstantiating(true)
    setInstanceError(null)
    const { hpMax, epMax } = enemyMaxStats(enemy)
    const id = crypto.randomUUID()
    const { error } = await supabase.from('enemy_instances').insert({ id, enemy_id: enemy.id, label: enemy.name + ' · ' + id.slice(0, 8), hp_current: hpMax, ep_current: epMax })
    setInstantiating(false)
    if (error) setInstanceError('Não foi possível instanciar o inimigo. Tente novamente.')
    else await load()
  }

  async function applyDamage(instance: InstanceRow, danoRecebido: number) {
    const next = Math.max(0, instance.hp_current - danoRecebido)
    setInstances((prev) => prev.map((i) => (i.id === instance.id ? { ...i, hp_current: next } : i)))
    await supabase.from('enemy_instances').update({ hp_current: next }).eq('id', instance.id)
  }

  async function toggleDefeated(instance: InstanceRow) {
    const status = instance.status === 'defeated' ? 'active' : 'defeated'
    setInstances((prev) => prev.map((i) => (i.id === instance.id ? { ...i, status } : i)))
    await supabase.from('enemy_instances').update({ status }).eq('id', instance.id)
  }

  async function removeInstance(id: string) {
    await supabase.from('enemy_instances').delete().eq('id', id)
    setInstances((prev) => prev.filter((i) => i.id !== id))
  }

  return (
    <SecaoCabeca id="inimigos" total={carregado ? enemies.length : undefined} desc="Fichas de inimigo e instâncias em jogo para rastrear PV e PE."
      acao={!criando && <button type="button" onClick={() => setCriando(true)} className={BOTAO_CRIAR}><Plus size={15} strokeWidth={2} /> Criar inimigo</button>}>
      {criando && <div className="mb-4 max-w-md"><AddEnemyCard elements={elements} onAdd={addEnemy} onClose={() => setCriando(false)} /></div>}
      {!carregado ? <FichasCarregando altura="h-[82px]" /> : erroLista ? (
        <p role="alert" className="font-body text-sm text-red-300">Não deu para carregar os inimigos. {erroLista}</p>
      ) : enemies.length === 0 ? (
        <p className="font-body text-sm text-neutral-500">Nenhum inimigo cadastrado ainda.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {enemies.map((enemy) => <EnemyCard key={enemy.id} enemy={enemy} />)}
        </div>
      )}

      <div className="mt-8">
        <h3 className="font-title text-lg font-semibold text-neutral-100">Instâncias em jogo</h3>
        {instanceError && <p role="alert" className="mt-3 text-red-300">{instanceError}</p>}
        {enemies.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {enemies.map((enemy) => (
              <form key={enemy.id} onSubmit={(e) => instantiate(enemy, e)}>
                <button
                  type="submit"
                  disabled={instantiating}
                  className="rounded border border-neutral-700 px-3 py-1.5 font-body text-xs text-neutral-300 transition-colors duration-300 hover:border-neutral-500 hover:text-white"
                >
                  + Instanciar {enemy.name}
                </button>
              </form>
            ))}
          </div>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {instances.length === 0 && <p className="font-body text-sm text-neutral-400">Nenhum inimigo instanciado ainda.</p>}
          {instances.map((instance) => {
            const enemy = enemies.find((en) => en.id === instance.enemy_id)
            if (!enemy) return null
            return (
              <InstanceCard
                key={instance.id}
                instance={instance}
                enemy={enemy}
                onApplyDamage={(dano) => applyDamage(instance, dano)}
                onToggleDefeated={() => toggleDefeated(instance)}
                onRemove={() => removeInstance(instance.id)}
                onRefillShield={() => {
                  const cheio = enemy.shield_max ?? 0
                  setInstances((prev) => prev.map((i) => (i.id === instance.id ? { ...i, shield_current: cheio } : i)))
                  void supabase.from('enemy_instances').update({ shield_current: cheio }).eq('id', instance.id)
                }}
              />
            )
          })}
        </div>
      </div>
    </SecaoCabeca>
  )
}
