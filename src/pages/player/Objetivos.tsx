import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, Eye, EyeOff, Pencil, Plus, RotateCcw, Trash2, Users, X } from 'lucide-react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import Voltar from '@/components/Voltar'

// 5.10: Objetivos (missões). Principal em dourado (o mesmo das Supremas), secundário em
// roxo e particular em azul. O banco só manda ao jogador o que o mestre revelou, e o
// particular só para quem é responsável (objetivos_lista, patch 47).

type Tipo = 'principal' | 'secundario' | 'particular'
type Status = 'ativo' | 'concluido' | 'falhou'
type Pessoa = { id: string; name: string; portrait_url: string | null }
type Objetivo = {
  id: string; titulo: string; descricao: string; tipo: Tipo; status: Status
  para_todos: boolean; revelado: boolean; updated_at: string; responsaveis: Pessoa[]
}

const TIPOS: { id: Tipo; nome: string; plural: string; cor: string }[] = [
  { id: 'principal', nome: 'Principal', plural: 'Objetivo principal', cor: '#fbbf24' },
  { id: 'secundario', nome: 'Secundário', plural: 'Objetivos secundários', cor: '#a78bfa' },
  { id: 'particular', nome: 'Particular', plural: 'Objetivos particulares', cor: '#60a5fa' },
]
const tipoDe = (t: Tipo) => TIPOS.find((x) => x.id === t)!
const STATUS_NOME: Record<Status, string> = { ativo: 'Ativo', concluido: 'Concluído', falhou: 'Falhou' }

/** Avisa quem está com a página aberta que algo mudou (o conteúdo vem sempre do banco, já filtrado). */
function useAvisos(recarregar: () => void) {
  const canal = useRef<RealtimeChannel | null>(null)
  useEffect(() => {
    const ch = supabase.channel('objetivos').on('broadcast', { event: 'mudou' }, () => recarregar()).subscribe()
    canal.current = ch
    return () => { canal.current = null; void supabase.removeChannel(ch) }
  }, [recarregar])
  return useCallback(() => { void canal.current?.send({ type: 'broadcast', event: 'mudou', payload: {} }) }, [])
}

function Retrato({ p, tamanho = 30 }: { p: Pessoa; tamanho?: number }) {
  return (
    <span title={p.name} className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-neutral-950 bg-neutral-800 font-title text-[10px] font-bold uppercase text-neutral-300"
      style={{ width: tamanho, height: tamanho }}>
      {p.portrait_url ? <img src={p.portrait_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : p.name.slice(0, 2)}
    </span>
  )
}

function Responsaveis({ o, elenco }: { o: Objetivo; elenco: Pessoa[] }) {
  const pessoas = o.para_todos ? elenco : o.responsaveis
  if (!pessoas.length) return null
  const nomes = o.para_todos ? 'Todos' : pessoas.map((p) => p.name).join(', ')
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex -space-x-2">{pessoas.slice(0, 6).map((p) => <Retrato key={p.id} p={p} />)}</div>
      {pessoas.length > 6 && <span className="font-mono text-xs text-neutral-500">+{pessoas.length - 6}</span>}
      <span className="truncate font-body text-xs text-neutral-400">{nomes}</span>
    </div>
  )
}

function Cartao({ o, elenco, mestre, onEditar, onMudar, onExcluir }: {
  o: Objetivo; elenco: Pessoa[]; mestre: boolean
  onEditar: () => void; onMudar: (campos: Partial<Objetivo>) => void; onExcluir: () => void
}) {
  const t = tipoDe(o.tipo)
  const [confirmar, setConfirmar] = useState(false)
  const fechado = o.status !== 'ativo'
  return (
    <article className={'relative border bg-neutral-900/90 transition-opacity duration-300 ' + (fechado ? 'border-neutral-800 opacity-70' : 'border-neutral-800')}
      style={{ '--glow': t.cor } as CSSProperties}>
      <HudCorners color={t.cor} />
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: t.cor }} />
      <div className="flex flex-col gap-3 py-4 pl-5 pr-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.25em]" style={{ color: t.cor }}>{t.nome}</span>
          {fechado && <span className={'flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.2em] ' + (o.status === 'concluido' ? 'text-emerald-400' : 'text-red-400')}>
            {o.status === 'concluido' ? <Check size={12} /> : <X size={12} />} {STATUS_NOME[o.status]}
          </span>}
          {mestre && !o.revelado && <span className="flex items-center gap-1 border border-neutral-700 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-neutral-400"><EyeOff size={11} /> Só o mestre vê</span>}
        </div>
        <h3 className={'font-title text-lg font-bold leading-snug text-white ' + (o.status === 'concluido' ? 'line-through decoration-neutral-500' : '')}>{o.titulo}</h3>
        {o.descricao && <p className="whitespace-pre-line font-body text-sm leading-relaxed text-neutral-300">{o.descricao}</p>}
        <Responsaveis o={o} elenco={elenco} />
        {mestre && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-800 pt-3">
            <Acao onClick={onEditar} icone={<Pencil size={13} />}>Editar</Acao>
            <Acao onClick={() => onMudar({ revelado: !o.revelado })} icone={o.revelado ? <EyeOff size={13} /> : <Eye size={13} />}>{o.revelado ? 'Esconder' : 'Revelar'}</Acao>
            {o.status === 'ativo'
              ? <><Acao onClick={() => onMudar({ status: 'concluido' })} icone={<Check size={13} />}>Concluir</Acao><Acao onClick={() => onMudar({ status: 'falhou' })} icone={<X size={13} />}>Falhou</Acao></>
              : <Acao onClick={() => onMudar({ status: 'ativo' })} icone={<RotateCcw size={13} />}>Reabrir</Acao>}
            {confirmar
              ? <span className="ml-auto flex items-center gap-1.5 font-body text-xs text-neutral-400">Excluir de vez?
                  <button type="button" onClick={onExcluir} className="rounded bg-red-500/90 px-2.5 py-1 font-semibold text-white hover:bg-red-500">Sim</button>
                  <button type="button" onClick={() => setConfirmar(false)} className="rounded border border-neutral-700 px-2.5 py-1 hover:text-white">Não</button>
                </span>
              : <button type="button" onClick={() => setConfirmar(true)} aria-label="Excluir objetivo" className="ml-auto flex min-h-9 items-center px-2 text-neutral-500 transition-colors hover:text-red-400"><Trash2 size={14} /></button>}
          </div>
        )}
      </div>
    </article>
  )
}

function Acao({ onClick, icone, children }: { onClick: () => void; icone: ReactNode; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-9 items-center gap-1.5 border border-neutral-800 px-2.5 font-body text-xs text-neutral-300 transition-colors hover:border-neutral-600 hover:text-white">
      {icone} {children}
    </button>
  )
}

type Rascunho = { id?: string; titulo: string; descricao: string; tipo: Tipo; para_todos: boolean; revelado: boolean; responsaveis: string[] }
const NOVO: Rascunho = { titulo: '', descricao: '', tipo: 'secundario', para_todos: false, revelado: false, responsaveis: [] }
const campo = 'w-full border border-neutral-800 bg-neutral-950 px-3 py-2.5 font-body text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-neutral-500 focus:outline-none'
const rotulo = 'mb-1.5 block font-mono text-[11px] uppercase tracking-[0.25em] text-neutral-500'

function Formulario({ inicial, elenco, onSalvar, onCancelar }: { inicial: Rascunho; elenco: Pessoa[]; onSalvar: (r: Rascunho) => Promise<string | null>; onCancelar: () => void }) {
  const [r, setR] = useState(inicial)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const cor = tipoDe(r.tipo).cor
  const alternar = (id: string) => setR((a) => ({ ...a, responsaveis: a.responsaveis.includes(id) ? a.responsaveis.filter((x) => x !== id) : [...a.responsaveis, id] }))
  const salvar = async () => {
    if (!r.titulo.trim()) { setErro('Dê um título ao objetivo.'); return }
    setSalvando(true); setErro(null)
    const e = await onSalvar(r)
    setSalvando(false)
    if (e) setErro(e)
  }
  return (
    <div className="relative border border-neutral-800 bg-neutral-900/95 p-5">
      <HudCorners color={cor} />
      <div className="flex flex-col gap-4">
        <div>
          <span className={rotulo}>Tipo</span>
          <div className="grid grid-cols-3 gap-1.5">
            {TIPOS.map((t) => (
              <button key={t.id} type="button" onClick={() => setR({ ...r, tipo: t.id })} aria-pressed={r.tipo === t.id}
                className={'min-h-10 whitespace-nowrap border px-1 font-body text-[13px] transition-colors sm:text-sm ' + (r.tipo === t.id ? 'text-neutral-950' : 'border-neutral-800 text-neutral-300 hover:text-white')}
                style={r.tipo === t.id ? { background: t.cor, borderColor: t.cor } : undefined}>{t.nome}</button>
            ))}
          </div>
        </div>
        <label><span className={rotulo}>Título</span><input value={r.titulo} onChange={(e) => setR({ ...r, titulo: e.target.value })} maxLength={120} placeholder="ex: Encontrar o Expresso" className={campo} /></label>
        <label><span className={rotulo}>Descrição</span><textarea value={r.descricao} onChange={(e) => setR({ ...r, descricao: e.target.value })} rows={4} maxLength={4000} placeholder="O que precisa ser feito, pistas, onde começar." className={campo + ' resize-y'} /></label>
        <div>
          <span className={rotulo}>Responsáveis</span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setR({ ...r, para_todos: !r.para_todos })} aria-pressed={r.para_todos}
              className={'flex min-h-10 items-center gap-1.5 border px-3 font-body text-sm transition-colors ' + (r.para_todos ? 'border-white bg-white text-neutral-950' : 'border-neutral-800 text-neutral-300 hover:text-white')}>
              <Users size={14} /> Atribuir a todos
            </button>
            {!r.para_todos && elenco.map((p) => {
              const sim = r.responsaveis.includes(p.id)
              return (
                <button key={p.id} type="button" onClick={() => alternar(p.id)} aria-pressed={sim}
                  className={'flex min-h-10 items-center gap-2 border py-1 pl-1 pr-3 font-body text-sm transition-colors ' + (sim ? 'text-white' : 'border-neutral-800 text-neutral-400 hover:text-white')}
                  style={sim ? { borderColor: cor, background: cor + '22' } : undefined}>
                  <Retrato p={p} tamanho={28} /> {p.name}
                </button>
              )
            })}
          </div>
          {!elenco.length && <p className="mt-2 font-body text-xs text-neutral-500">Nenhuma ficha de jogador ainda.</p>}
        </div>
        <button type="button" role="switch" aria-checked={r.revelado} onClick={() => setR({ ...r, revelado: !r.revelado })}
          className="flex min-h-10 w-fit items-center gap-2 font-body text-sm text-neutral-300 hover:text-white">
          <span className={'relative h-5 w-9 rounded-full transition-colors ' + (r.revelado ? 'bg-emerald-500' : 'bg-neutral-700')}>
            <span className={'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ' + (r.revelado ? 'translate-x-4' : '')} />
          </span>
          {r.revelado ? 'Revelado aos jogadores' : 'Só o mestre vê'}
        </button>
        {erro && <p role="alert" className="font-body text-sm text-red-400">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={salvar} disabled={salvando} className="min-h-10 flex-1 bg-white px-4 font-body text-sm font-semibold text-neutral-950 transition-colors hover:bg-neutral-200 disabled:opacity-50">{salvando ? 'Salvando…' : r.id ? 'Salvar' : 'Criar objetivo'}</button>
          <button type="button" onClick={onCancelar} className="min-h-10 border border-neutral-700 px-4 font-body text-sm text-neutral-300 hover:text-white">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

export default function Objetivos() {
  const { isMestre, loading } = useAuth()
  const [lista, setLista] = useState<Objetivo[] | null>(null)
  const [elenco, setElenco] = useState<Pessoa[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<'ativos' | 'fechados'>('ativos')
  const [editando, setEditando] = useState<Rascunho | null>(null)

  const recarregar = useCallback(async () => {
    const [{ data, error }, el] = await Promise.all([supabase.rpc('objetivos_lista'), supabase.rpc('objetivos_elenco')])
    if (error) { setErro(/objetivos_lista|function/.test(error.message) ? 'Rode o patch 47 no Supabase.' : error.message); setLista([]); return }
    setErro(null); setLista((data as Objetivo[]) ?? []); setElenco((el.data as Pessoa[]) ?? [])
  }, [])
  useEffect(() => { void recarregar() }, [recarregar])
  const avisar = useAvisos(recarregar)

  const salvar = async (r: Rascunho) => {
    const linha = { titulo: r.titulo.trim(), descricao: r.descricao.trim(), tipo: r.tipo, para_todos: r.para_todos, revelado: r.revelado, updated_at: new Date().toISOString() }
    const { data, error } = r.id
      ? await supabase.from('objetivos').update(linha).eq('id', r.id).select('id').single()
      : await supabase.from('objetivos').insert(linha).select('id').single()
    if (error || !data) return error?.message ?? 'Não foi possível salvar.'
    const id = (data as { id: string }).id
    await supabase.from('objetivo_responsaveis').delete().eq('objetivo_id', id)
    if (!r.para_todos && r.responsaveis.length) {
      const { error: e2 } = await supabase.from('objetivo_responsaveis').insert(r.responsaveis.map((character_id) => ({ objetivo_id: id, character_id })))
      if (e2) return e2.message
    }
    setEditando(null); await recarregar(); avisar()
    return null
  }
  const mudar = async (o: Objetivo, campos: Partial<Objetivo>) => {
    setLista((l) => l?.map((x) => (x.id === o.id ? { ...x, ...campos } : x)) ?? l)
    const { error } = await supabase.from('objetivos').update({ ...campos, updated_at: new Date().toISOString() }).eq('id', o.id)
    if (error) setErro(error.message)
    await recarregar(); avisar()
  }
  const excluir = async (o: Objetivo) => {
    setLista((l) => l?.filter((x) => x.id !== o.id) ?? l)
    await supabase.from('objetivos').delete().eq('id', o.id)
    avisar()
  }

  const visiveis = useMemo(() => (lista ?? []).filter((o) => (aba === 'ativos') === (o.status === 'ativo')), [lista, aba])
  const contagem = useMemo(() => ({ ativos: (lista ?? []).filter((o) => o.status === 'ativo').length, fechados: (lista ?? []).filter((o) => o.status !== 'ativo').length }), [lista])
  if (loading) return null

  return (
    <div className="character-sheet mx-auto max-w-4xl px-6 py-16">
      <Voltar className="mb-4" />
      <Reveal trigger="mount" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Diário da jornada</p>
          <h1 className="font-title text-3xl font-bold text-white">Objetivos</h1>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {TIPOS.map((t) => <span key={t.id} className="flex items-center gap-1.5 font-body text-xs text-neutral-400"><span className="h-2 w-2 rotate-45" style={{ background: t.cor }} aria-hidden /> {t.nome}</span>)}
          </div>
        </div>
        {isMestre && !editando && (
          <button type="button" onClick={() => setEditando({ ...NOVO })} className="flex min-h-10 items-center gap-1.5 bg-white px-4 font-body text-sm font-semibold text-neutral-950 transition-colors hover:bg-neutral-200">
            <Plus size={15} strokeWidth={2} /> Novo objetivo
          </button>
        )}
      </Reveal>

      {editando && <div className="mt-8"><Formulario key={editando.id ?? 'novo'} inicial={editando} elenco={elenco} onSalvar={salvar} onCancelar={() => setEditando(null)} /></div>}

      <Reveal trigger="mount" delay={60} className="mt-8">
        <div role="tablist" className="flex gap-6 border-b border-neutral-800">
          {([['ativos', 'Em andamento'], ['fechados', 'Encerrados']] as const).map(([id, nome]) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}
              className={'relative -mb-px min-h-11 border-b-2 font-title text-sm font-semibold transition-colors ' + (aba === id ? 'border-white text-white' : 'border-transparent text-neutral-500 hover:text-neutral-300')}>
              {nome} <span className="ml-1 font-mono text-xs font-normal text-neutral-500">{contagem[id]}</span>
            </button>
          ))}
        </div>

        {erro && <p role="alert" className="mt-6 font-body text-sm text-red-400">{erro}</p>}
        {lista === null ? (
          <div className="mt-6 flex flex-col gap-3" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="fichas-vazio h-32 border border-neutral-900 bg-neutral-900/60" />)}</div>
        ) : visiveis.length === 0 ? (
          <p className="mt-10 text-center font-body text-sm text-neutral-500">
            {aba === 'ativos' ? (isMestre ? 'Nenhum objetivo em andamento. Crie o primeiro.' : 'Nenhum objetivo por enquanto. O mestre revela quando a jornada pedir.') : 'Nada encerrado ainda.'}
          </p>
        ) : (
          <div className="mt-6 flex flex-col gap-10">
            {TIPOS.map((t) => {
              const doTipo = visiveis.filter((o) => o.tipo === t.id)
              if (!doTipo.length) return null
              return (
                <section key={t.id} aria-label={t.plural}>
                  <h2 className="mb-3 flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.3em]" style={{ color: t.cor }}>
                    <span className="h-2 w-2 rotate-45" style={{ background: t.cor }} aria-hidden /> {t.plural}
                  </h2>
                  <div className={'grid gap-3 ' + (t.id === 'principal' ? '' : 'md:grid-cols-2')}>
                    {doTipo.map((o) => (
                      <Cartao key={o.id} o={o} elenco={elenco} mestre={isMestre}
                        onEditar={() => { setEditando({ id: o.id, titulo: o.titulo, descricao: o.descricao, tipo: o.tipo, para_todos: o.para_todos, revelado: o.revelado, responsaveis: o.responsaveis.map((p) => p.id) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                        onMudar={(c) => void mudar(o, c)} onExcluir={() => void excluir(o)} />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </Reveal>
    </div>
  )
}
