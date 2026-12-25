import { useState, type FormEvent } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { gerarNomeEDescricao } from '@/lib/habilidadeIA'
import GlowCard from './GlowCard'
import { AREAS, ATTRIBUTES, EFFECTS, ABILITY_ELEMENTS, RETIRED_KINDS, defaultEffect, SUMMON_ATTACK_MULT, SUMMON_MAX, SUMMON_PCT, summonCount, validateDefinition, isCombatSupported, type AbilityArea, type AbilityDefinition, type Effect, type EffectKind } from '@/lib/abilityDefinition'
import { GameIcon, SUMMON_ICON } from '@/lib/abilityIcons'
import IconPicker from './IconPicker'
import EffectChips from './EffectChips'
import type { AbilityTier } from '@/lib/diceEngine'
import { knownConditions, conditionsForElement, dotBonusForTier, particleForElement, particleStep, standardConditions, type ConditionEntry, type ConditionId } from '@/lib/conditions'

/** Linha de uma condição no formulário: nome, efeito por turno e caixa de seleção. */
function ConditionOption({ entry, bonus, checked, onToggle }: {
  entry: ConditionEntry
  bonus: number
  checked: boolean
  onToggle: () => void
}) {
  const perTurn = entry.perTurnPctHp != null
    ? `${Math.round((entry.perTurnPctHp + (entry.kind === 'dano_periodico' ? bonus : 0)) * 100)}% do PV por turno`
    : entry.attribute && entry.perTurnAmount
      ? `${ATTRIBUTES[entry.attribute]} ${entry.perTurnAmount > 0 ? '+' : ''}${entry.perTurnAmount}`
      : 'estado'
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      <span className="min-w-0"><span className="text-neutral-100">{entry.name}</span> <span className="text-neutral-400">{perTurn} · {entry.turns} turno(s)</span></span>
    </label>
  )
}

/** Como a invocação fica no combate: ícone do nível, força e limite. */
function SummonPreview({ tier, level }: { tier: AbilityTier; level: number }) {
  const t = (tier in SUMMON_PCT ? tier : 'comum') as keyof typeof SUMMON_PCT
  const { Icon, color, label } = SUMMON_ICON[t]
  const qty = summonCount(t, level)
  return (
    <div className="mt-3 flex items-center gap-3 rounded border border-neutral-800 p-3 text-sm text-neutral-300">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 bg-neutral-900" style={{ borderColor: color, color }}><Icon size={26} aria-hidden /></span>
      <p>
        <span className="text-neutral-100">Unidade {label}</span> · {qty} {qty === 1 ? 'unidade' : 'unidades'} por uso <span className="text-neutral-500">(qualidade + nível; até {SUMMON_MAX} em campo)</span><br />
        PV: {Math.round(SUMMON_PCT[t] * 100)}% do seu PV máximo · atributos: {Math.round(SUMMON_PCT[t] * 100)}% dos seus · ataque: {String(SUMMON_ATTACK_MULT[t]).replace('.', ',')}x o seu ataque básico, 1 por turno.
        <span className="block text-neutral-500">Age no seu turno. O que ela faz em cena fica com a narrativa do mestre.</span>
      </p>
    </div>
  )
}

export type AbilityInput = { name: string; description: string; tier: AbilityTier; level: number; definition: AbilityDefinition; icon: string | null }
// Rótulo acima do campo e título acima de cada bloco, sem legenda presa na borda.
const rotulo = 'mb-1.5 block text-sm text-neutral-400'
const secao = 'mb-2 font-title text-sm font-semibold uppercase tracking-[0.14em] text-neutral-200'
const caixa = 'min-w-0 rounded border border-neutral-800 bg-neutral-950/40 p-3'
const input = 'w-full min-w-0 min-h-11 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-base text-neutral-100'
/**
 * Cria ou edita (com `initial`) uma habilidade. Na edição o formulário já abre
 * preenchido e `onCancel` fecha sem salvar.
 */
export default function AbilityBuilder({ onAdd, initial, onCancel }: {
  onAdd: (value: AbilityInput) => Promise<void>
  initial?: AbilityInput
  onCancel?: () => void
}) {
  const editing = !!initial
  const [open, setOpen] = useState(editing)
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [tier, setTier] = useState<AbilityTier>(initial?.tier ?? 'comum')
  const [level, setLevel] = useState(initial?.level ?? 1)
  const [effects, setEffects] = useState<Effect[]>(initial?.definition.effects ?? [defaultEffect()])
  const [condicoes, setCondicoes] = useState<ConditionId[]>(knownConditions(initial?.definition.condicoes))
  const [particulas, setParticulas] = useState(initial?.definition.particulas ?? false)
  const [area, setArea] = useState<AbilityArea | null>(initial?.definition.area ?? null)
  const [icon, setIcon] = useState<string | null>(initial?.icon ?? null)
  const [summonName, setSummonName] = useState(initial?.definition.summonName ?? '')
  const hasSummon = effects.some(e => e.kind === 'invocacao')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const [erroIA, setErroIA] = useState<string | null>(null)
  const element = effects[0]?.element ?? null
  const particle = particleForElement(element)
  const dotBonus = dotBonusForTier(tier)
  const definition: AbilityDefinition = { version: 1, effects, condicoes, particulas, ...(area ? { area } : {}), ...(hasSummon && summonName.trim() ? { summonName: summonName.trim() } : {}) }
  const ready = isCombatSupported(definition)
  const close = () => { if (onCancel) onCancel(); else setOpen(false) }
  function update(index: number, patch: Partial<Effect>) {
    setEffects(previous => previous.map((effect, i) => i === index ? { ...effect, ...patch } : effect))
  }
  function changeKind(index: number, kind: EffectKind) {
    setEffects(previous => previous.map((effect, i) => {
      if (i !== index) return effect
      const next = defaultEffect(kind)
      if (index !== 0 && previous[0].kind === 'movimento') next.target = 'self'
      return next
    }))
  }
  async function gerar() {
    const problem = validateDefinition(definition)
    if (problem) { setErroIA(problem); return }
    setGerando(true); setErroIA(null)
    try {
      const r = await gerarNomeEDescricao(definition, tier, level, name)
      setName(r.nome); setDescription(r.descricao)
    } catch (cause) {
      setErroIA((cause as Error).message)
    } finally { setGerando(false) }
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const problem = validateDefinition(definition)
    if (problem || !name.trim() || !Number.isInteger(level) || level < 1 || level > 10) {
      setError(problem ?? 'Informe nome e nível inteiro de 1 a 10.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onAdd({ name: name.trim(), description: description.trim(), tier, level, definition, icon })
      if (editing) { close(); return }
      setName(''); setDescription(''); setTier('comum'); setLevel(1); setEffects([defaultEffect()]); setCondicoes([]); setParticulas(false); setArea(null); setIcon(null); setSummonName(''); setOpen(false)
    } catch (cause) {
      setError((cause as { message?: string })?.message ?? 'Não foi possível salvar. Seus campos foram preservados.')
    } finally { setSaving(false) }
  }
  if (!open) return <button onClick={() => setOpen(true)} className="flex min-h-[120px] items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-700 text-sm text-neutral-300"><Plus size={16} />Adicionar habilidade</button>
  return <GlowCard className="sm:col-span-2 lg:col-span-full" contentClassName="p-5">
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center gap-3">
        <GameIcon icon={icon} element={element} kind={effects[0].kind} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="font-title text-lg">{editing ? 'Editar habilidade' : 'Criar habilidade'}</h3>
          <EffectChips definition={definition} />
        </div>
      </div>
      <label><span className={rotulo}>Nome</span><input required maxLength={100} value={name} onChange={e => setName(e.target.value)} className={input} /></label>
      <div><p className={rotulo}>Ícone</p><IconPicker value={icon} element={element} onChange={setIcon} /></div>
      <label title="Só narrativa: não altera as regras."><span className={rotulo}>Descrição</span><textarea maxLength={2000} rows={description.length > 140 ? 5 : 2} value={description} onChange={e => setDescription(e.target.value)} className={input} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className={rotulo}>Tier</span><select aria-label="Tier" value={tier} onChange={e => setTier(e.target.value as AbilityTier)} className={input}><option value="comum">Comum</option><option value="especial">Especial</option><option value="suprema">Suprema</option></select></label>
        <label><span className={rotulo}>Nível</span><input type="number" min={1} max={10} step={1} value={level} onChange={e => setLevel(Number(e.target.value))} className={input} /></label>
        <label title="Em área, cada alvo dentro do círculo recebe o efeito inteiro." className="sm:col-span-2"><span className={rotulo}>Alcance</span><select aria-label="Alcance" value={area ?? ''} onChange={e => setArea((e.target.value || null) as AbilityArea | null)} className={input}><option value="">Alvo único</option>{Object.entries(AREAS).map(([id, a]) => <option key={id} value={id}>{a.label}</option>)}</select></label>
      </div>
      {effects.map((effect, index) => <section key={index} className="min-w-0">
        <h4 className={secao}>{index === 0 ? 'Efeito principal' : 'Efeito adicional ' + index}</h4>
        <div className={caixa}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className={rotulo}>Categoria</span><select aria-label="Categoria" value={effect.kind} onChange={e => changeKind(index, e.target.value as EffectKind)} className={input}>{Object.entries(EFFECTS).filter(([id]) => id === effect.kind || !RETIRED_KINDS.includes(id as EffectKind)).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          {!['invocacao','reacoes'].includes(effect.kind) && <label><span className={rotulo}>Atributo escalador</span><select aria-label="Atributo escalador" value={effect.scaler} onChange={e => update(index, { scaler: e.target.value as Effect['scaler'] })} className={input}>{Object.entries(ATTRIBUTES).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
          {!['invocacao','reacoes'].includes(effect.kind) && <label><span className={rotulo}>Elemento</span><select aria-label="Elemento" value={effect.element ?? ''} onChange={e => update(index, { element: e.target.value || null, appliesElement: !!e.target.value, duration: e.target.value ? effect.duration ?? 1 : ['buff','debuff','controle','preparacao'].includes(effect.kind) ? effect.duration : null })} className={input}><option value="">Nenhum</option>{ABILITY_ELEMENTS.map(name => <option key={name}>{name}</option>)}</select></label>}
          <label><span className={rotulo}>Destinatário</span><select aria-label="Destinatário" value={effect.target} onChange={e => update(index, { target: e.target.value as Effect['target'] })} className={input}>
            {(['dano','debuff','controle'].includes(effect.kind) ? ['enemy'] : ['movimento','invocacao','reacoes'].includes(effect.kind) || effects[0].kind === 'movimento' ? ['self'] : effect.kind === 'energia' ? ['ally'] : ['ally','self']).map(target => <option key={target} value={target}>{({ enemy: 'Adversário', ally: effect.kind === 'energia' ? 'Outro aliado' : 'Aliado (incluindo você)', self: 'Somente você' } as Record<string,string>)[target]}</option>)}
          </select></label>
          {['buff','debuff'].includes(effect.kind) && <>
            <label><span className={rotulo}>Atributo alterado</span><select aria-label="Atributo alterado" value={effect.attribute ?? ''} onChange={e => update(index, { attribute: e.target.value as Effect['attribute'] || null })} className={input}><option value="">Selecione</option>{Object.entries(ATTRIBUTES).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label><span className={rotulo}>{effect.kind === 'buff' ? 'Aumento' : 'Redução'} em pontos</span><input type="number" min={1} max={10} step={1} value={effect.amount ?? ''} onChange={e => update(index, { amount: e.target.value ? Number(e.target.value) : null })} className={input} /></label>
          </>}
          {['controle','preparacao','purificacao'].includes(effect.kind) && <label><span className={rotulo}>Comportamento</span><select aria-label="Comportamento" value={effect.state ?? ''} onChange={e => update(index, { state: e.target.value as Effect['state'] || null })} className={input}><option value="">Selecione</option>{(effect.kind === 'controle' ? ['medo','imobilizacao','silencio','atordoamento'] : effect.kind === 'preparacao' ? ['marca'] : ['remover_penalidade']).map(state => <option key={state} value={state}>{state.replaceAll('_',' ')}</option>)}</select></label>}
          {effect.kind === 'invocacao' && <>
            <label><span className={rotulo}>Nome da invocação</span><input maxLength={40} placeholder="Invocação" value={summonName} onChange={e => setSummonName(e.target.value)} className={input} /></label>
            <label><span className={rotulo}>Duração (turnos do invocador)</span><input type="number" min={1} max={20} step={1} value={effect.duration ?? ''} onChange={e => update(index, { duration: e.target.value ? Number(e.target.value) : null })} className={input} /></label>
          </>}
          {effect.kind === 'reacoes' && <>
            <label><span className={rotulo}>Reações a mais por rodada</span><input type="number" min={1} max={5} step={1} value={effect.amount ?? ''} onChange={e => update(index, { amount: e.target.value ? Number(e.target.value) : null })} className={input} /></label>
            <label><span className={rotulo}>Duração (rodadas, contando a do uso)</span><input type="number" min={1} max={5} step={1} value={effect.duration ?? ''} onChange={e => update(index, { duration: e.target.value ? Number(e.target.value) : null })} className={input} /></label>
          </>}
          {(effect.appliesElement || ['buff','debuff','controle','preparacao'].includes(effect.kind)) && <label title={effect.kind === 'controle' ? 'Conta os turnos do alvo. Atordoamento dura sempre 1; os outros, até 2.' : "Cada turno = um 'Próximo turno' do mestre."}><span className={rotulo}>{effect.kind === 'controle' ? 'Duração (turnos do alvo, até 2)' : 'Duração (turnos)'}</span><input type="number" min={1} max={40} step={1} value={effect.duration ?? ''} onChange={e => update(index, { duration: e.target.value ? Number(e.target.value) : null })} className={input} /></label>}
        </div>
        {effect.kind === 'invocacao' && <SummonPreview tier={tier} level={level} />}
        {effect.element && <label title="A marca pode reagir com marcas de outros elementos postas pela sua equipe." className="mt-3 flex min-h-11 items-center gap-2"><input type="checkbox" checked={effect.appliesElement} onChange={e => update(index, { appliesElement: e.target.checked, duration: e.target.checked ? effect.duration ?? 1 : ['buff','debuff','controle','preparacao'].includes(effect.kind) ? effect.duration : null })} />Aplicar marca elemental</label>}
        {index > 0 && <button type="button" className="mt-2 min-h-11 text-red-300" onClick={() => setEffects(previous => previous.filter((_,i) => i !== index))}>Remover efeito {index}</button>}
        </div>
      </section>)}
      <button type="button" disabled={effects.length >= 8 || saving} onClick={() => setEffects(previous => [...previous, defaultEffect(effects[0].kind === 'movimento' ? 'movimento' : 'debuff')])} className="min-h-11 rounded border border-neutral-600 px-3 disabled:opacity-50">Adicionar efeito</button>
      <section className="min-w-0">
        <h4 className={secao} title="O alvo sofre o efeito por alguns turnos depois do golpe; o tier soma no % do dano.">Danos contínuos <span className="font-body font-normal normal-case tracking-normal text-neutral-500">até 3</span></h4>
        <div className={caixa + ' flex flex-col gap-0.5'}>
          {standardConditions().map((c) => (
            <ConditionOption key={c.id} entry={c} bonus={dotBonus} checked={condicoes.includes(c.id)} onToggle={() => setCondicoes((previous) => previous.includes(c.id) ? previous.filter((id) => id !== c.id) : previous.length >= 3 ? previous : [...previous, c.id])} />
          ))}
          {element && conditionsForElement(element).map((c) => (
              <ConditionOption key={c.id} entry={c} bonus={dotBonus} checked={condicoes.includes(c.id)} onToggle={() => setCondicoes((previous) => previous.includes(c.id) ? previous.filter((id) => id !== c.id) : previous.length >= 3 ? previous : [...previous, c.id])} />
          ))}
        </div>
      </section>

      <section className="min-w-0">
        <h4 className={secao}>Partículas</h4>
        <div className={caixa}>
        {particle ? (
          <>
            <label className="flex min-h-11 items-center gap-2 text-sm text-neutral-300">
              <input type="checkbox" checked={particulas} onChange={(e) => setParticulas(e.target.checked)} />
              Aplicar <span className="text-neutral-100">{particle.name}</span> no alvo
            </label>
            <p className="text-sm text-neutral-500" title="Duram 3 turnos do alvo, renovam a cada aplicação e acumulam sem teto.">{particleStep(tier)} por uso</p>
          </>
        ) : (
          <p className="text-sm text-neutral-500">Exige um elemento.</p>
        )}
        </div>
      </section>
      <div>
        <button type="button" onClick={() => void gerar()} disabled={gerando || saving} className="flex min-h-11 items-center gap-2 rounded border border-cyan-300/40 bg-cyan-300/10 px-4 text-sm text-cyan-100 disabled:opacity-50">
          <Sparkles size={16} aria-hidden />{gerando ? 'Gerando...' : 'Gerar nome e descrição com IA'}
        </button>
        <p className="mt-1 text-xs text-neutral-500">Preenche o nome e a descrição a partir dos efeitos acima. Dá para editar depois.</p>
        {erroIA && <p role="alert" className="mt-1 text-sm text-red-300">{erroIA}</p>}
      </div>
      {!ready && <p className="text-sm text-amber-200">Rascunho: algum efeito ainda não funciona no combate.</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={saving} className="min-h-11 rounded bg-white px-4 text-neutral-950 disabled:opacity-50">{saving ? 'Salvando...' : editing ? 'Salvar alterações' : ready ? 'Salvar habilidade' : 'Salvar rascunho'}</button>
        <button type="button" disabled={saving} onClick={close} className="min-h-11 rounded border border-neutral-700 px-4">Cancelar</button>
      </div>
    </form>
  </GlowCard>
}
