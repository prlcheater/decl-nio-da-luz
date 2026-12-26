import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ImagePlus, Lock, MapPin, Pencil, Plus, ScrollText, Skull, Trash2, Users, X, type LucideIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import Voltar from '@/components/Voltar'
import Carrossel from '@/components/Carrossel'
import Cronicas, { isFresh, type Lore } from '@/components/codice/Cronicas'
import { apagar, assinar, ehNovo, listar, salvar, trocarImagem, type Categoria, type Campos, type Registro } from '@/lib/codice'

// Códice dos jogadores: o lugar do conteúdo do universo. Passa para o lado entre as categorias;
// Inimigos se dividem por raça. O mestre escreve e revela; o jogador vê o que foi descoberto
// e, do resto, só que existe. Registro revelado há menos de 2 dias leva o selo "Novo".

type CatId = 'cronicas' | Categoria
const CATS: { id: CatId; nome: string; desc: string; icon: LucideIcon; cor: string }[] = [
  { id: 'cronicas', nome: 'Crônicas', desc: 'As histórias dos elementalistas da mesa.', icon: ScrollText, cor: '#fbbf24' },
  { id: 'personagens', nome: 'Personagens do mundo', desc: 'Quem move o universo além da mesa.', icon: Users, cor: '#a78bfa' },
  { id: 'inimigos', nome: 'Inimigos', desc: 'Raças e unidades hostis catalogadas.', icon: Skull, cor: '#f87171' },
  { id: 'locais', nome: 'Locais', desc: 'Lugares que o grupo registrou.', icon: MapPin, cor: '#34d399' },
]
const corDe = (c: CatId) => CATS.find((x) => x.id === c)!.cor
const SEM_RACA = '\u0000'
const nomeGrupo = (g: string | null) => (g === null ? 'Raça não identificada' : g || 'Sem raça')

type Nivel = { tipo: 'categorias' } | { tipo: 'cronicas' } | { tipo: 'grupos' } | { tipo: 'registros'; cat: Categoria; grupo?: string | null }

function Selo({ children, cor = '#fbbf24' }: { children: ReactNode; cor?: string }) {
  return <span className="lore-new absolute -right-2 -top-2 z-10 rounded-[3px] px-2 py-0.5 font-mono text-[12px] font-bold uppercase tracking-widest text-neutral-950" style={{ background: cor }}>{children}</span>
}

function Moldura({ cor, children, className = '' }: { cor: string; children: ReactNode; className?: string }) {
  const style: CSSProperties & Record<'--glow', string> = { '--glow': cor, background: `linear-gradient(#101012, #101012) padding-box, linear-gradient(135deg, ${cor}, ${cor}33) border-box`, borderColor: 'transparent' }
  return <div className={'glow-card relative flex h-full w-full flex-col rounded-[4px] border text-center ' + className} style={style}><HudCorners color={cor} />{children}</div>
}

function Capa({ url, children }: { url: string | null | undefined; children?: ReactNode }) {
  return (
    <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-t-[3px] bg-neutral-950">
      {url && <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-t from-[#101012] via-transparent to-transparent" />
      {children}
    </div>
  )
}

function CardRegistro({ r, url, ativo, mestre }: { r: Registro; url?: string; ativo: boolean; mestre: boolean }) {
  const cor = corDe(r.categoria)
  if (!r.revelado && !mestre) {
    return (
      <Moldura cor="#3f3f46" className="items-center justify-center px-6">
        <Lock size={34} className="text-neutral-600" aria-hidden />
        <p className="mt-4 font-title text-2xl font-bold tracking-[0.3em] text-neutral-600">???</p>
        <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.25em] text-neutral-500">Não descoberto</p>
      </Moldura>
    )
  }
  return (
    <Moldura cor={r.revelado ? cor : '#71717a'}>
      {r.revelado && ehNovo(r) && <Selo cor={cor}>Novo</Selo>}
      {!r.revelado && <Selo cor="#a1a1aa">Oculto</Selo>}
      <Capa url={url}>{!url && <span className="absolute inset-0 flex items-center justify-center font-title text-5xl font-bold text-neutral-800">{(r.titulo || '?')[0]}</span>}</Capa>
      <div className="flex flex-1 flex-col px-5 pb-5">
        <p className="font-title text-lg font-bold text-white">{r.titulo || 'Sem título'}</p>
        {r.subtitulo && <p className="font-mono text-[12px] uppercase tracking-[0.2em]" style={{ color: cor }}>{r.subtitulo}</p>}
        <p className="mt-2 line-clamp-4 font-body text-xs leading-relaxed text-neutral-400">{r.texto?.trim() || 'Ainda sem texto.'}</p>
        {ativo && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest" style={{ color: cor }}>Toque para ler</span>}
      </div>
    </Moldura>
  )
}

type Grupo = { chave: string; nome: string | null; itens: Registro[] }

function CardGrupo({ g, url, ativo }: { g: Grupo; url?: string; ativo: boolean }) {
  const cor = corDe('inimigos')
  const achados = g.itens.filter((r) => r.revelado).length
  const novos = g.itens.filter((r) => r.revelado && ehNovo(r)).length
  return (
    <Moldura cor={achados ? cor : '#3f3f46'}>
      {novos > 0 && <Selo cor={cor}>{novos === 1 ? 'Novo' : `${novos} novos`}</Selo>}
      <Capa url={url}>{!url && <Skull size={56} className="absolute inset-0 m-auto text-neutral-800" aria-hidden />}</Capa>
      <div className="flex flex-1 flex-col items-center px-5 pb-5">
        <p className={'font-title text-xl font-bold ' + (g.nome === null ? 'text-neutral-500' : 'text-white')}>{nomeGrupo(g.nome)}</p>
        <p className="mt-1 font-mono text-[12px] uppercase tracking-[0.2em] text-neutral-400">{achados} de {g.itens.length} {g.itens.length === 1 ? 'unidade descoberta' : 'unidades descobertas'}</p>
        {ativo && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest" style={{ color: cor }}>Toque para abrir</span>}
      </div>
    </Moldura>
  )
}

function CardCategoria({ c, info, novos, ativo }: { c: (typeof CATS)[number]; info: string; novos: number; ativo: boolean }) {
  const Icon = c.icon
  return (
    <Moldura cor={c.cor} className="items-center justify-center px-6">
      {novos > 0 && <Selo cor={c.cor}>{novos === 1 ? 'Novo' : `${novos} novos`}</Selo>}
      <span className="flex h-20 w-20 items-center justify-center rounded-full border" style={{ borderColor: c.cor + '66', boxShadow: `inset 0 0 24px ${c.cor}22` }}><Icon size={34} style={{ color: c.cor }} aria-hidden /></span>
      <p className="mt-5 font-title text-2xl font-bold text-white">{c.nome}</p>
      <p className="mt-2 font-body text-sm text-neutral-400">{c.desc}</p>
      <p className="mt-4 font-mono text-[12px] uppercase tracking-[0.2em]" style={{ color: c.cor }}>{info}</p>
      {ativo && <span className="mt-6 font-mono text-[12px] uppercase tracking-widest text-neutral-400">Toque para entrar</span>}
    </Moldura>
  )
}

function Leitura({ r, url, mestre, onEditar, onFechar }: { r: Registro; url?: string; mestre: boolean; onEditar: () => void; onFechar: () => void }) {
  const cor = corDe(r.categoria)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={r.titulo ?? 'Registro'} onClick={onFechar}>
      <div className="lore-open relative flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[4px] border"
        style={{ background: `linear-gradient(#0c0c0e, #0c0c0e) padding-box, linear-gradient(135deg, ${cor}, ${cor}33) border-box`, borderColor: 'transparent' }}
        onClick={(e) => e.stopPropagation()}>
        <HudCorners color={cor} />
        <div className="overflow-y-auto">
          {url && <img src={url} alt="" className="max-h-[45dvh] w-full bg-neutral-950 object-contain" />}
          <div className="px-6 py-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-title text-2xl font-bold text-white">{r.titulo || 'Sem título'}</p>
                <p className="font-mono text-[12px] uppercase tracking-[0.25em]" style={{ color: cor }}>{[r.subtitulo, r.categoria === 'inimigos' ? r.grupo : null].filter(Boolean).join(' · ')}</p>
              </div>
              {mestre && <button onClick={onEditar} className="flex items-center gap-1.5 rounded-[3px] border border-white/15 px-2.5 py-1 font-body text-xs text-neutral-300 hover:text-white"><Pencil size={13} /> Editar</button>}
              <button onClick={onFechar} aria-label="Fechar" className="text-neutral-500 hover:text-white"><X size={20} /></button>
            </div>
            <p className="mt-4 whitespace-pre-line font-body text-sm leading-relaxed text-neutral-300">{r.texto?.trim() || 'Ainda sem texto.'}</p>
            {r.revelado_em && <p className="mt-6 font-mono text-[12px] uppercase tracking-widest text-neutral-500">Descoberto em {new Date(r.revelado_em).toLocaleDateString('pt-BR')}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

const campo = 'w-full rounded-[3px] border border-neutral-700 bg-neutral-950 px-3 py-2 font-body text-sm text-white outline-none focus:border-neutral-400'
const rotulo = 'mb-1 block font-mono text-[12px] uppercase tracking-widest text-neutral-400'

function Editor({ inicial, url, grupos, onFechar, onSalvo }: { inicial: Registro | Campos; url?: string; grupos: string[]; onFechar: () => void; onSalvo: () => void }) {
  const id = 'id' in inicial ? inicial.id : null
  const [f, setF] = useState<Campos>({ categoria: inicial.categoria, grupo: inicial.grupo ?? '', titulo: inicial.titulo ?? '', subtitulo: inicial.subtitulo ?? '', texto: inicial.texto ?? '', ordem: inicial.ordem, revelado: inicial.revelado })
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const previa = useMemo(() => (arquivo ? URL.createObjectURL(arquivo) : url), [arquivo, url])
  useEffect(() => () => { if (arquivo && previa) URL.revokeObjectURL(previa) }, [arquivo, previa])
  const set = (p: Partial<Campos>) => setF((v) => ({ ...v, ...p }))
  const inimigo = f.categoria === 'inimigos'

  const enviar = async () => {
    if (!f.titulo?.trim()) { setErro('Dê um título.'); return }
    if (inimigo && !f.grupo?.trim()) { setErro('Diga a raça.'); return }
    setOcupado(true); setErro(null)
    try {
      const novoId = await salvar(id, f)
      if (arquivo) await trocarImagem(novoId, 'imagem' in inicial ? inicial.imagem : null, arquivo)
      onSalvo()
    } catch (e) { setErro((e as Error).message); setOcupado(false) }
  }
  const remover = async () => {
    if (!('id' in inicial) || !window.confirm(`Apagar "${inicial.titulo || 'este registro'}"? Não dá para desfazer.`)) return
    setOcupado(true)
    try { await apagar(inicial); onSalvo() } catch (e) { setErro((e as Error).message); setOcupado(false) }
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={id ? 'Editar registro' : 'Novo registro'}>
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-[4px] border border-neutral-700 bg-[#0c0c0e]">
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
          <p className="font-title text-lg font-bold text-white">{id ? 'Editar registro' : 'Novo registro'} · {CATS.find((c) => c.id === f.categoria)?.nome}</p>
          <button onClick={onFechar} aria-label="Fechar" className="text-neutral-500 hover:text-white"><X size={18} /></button>
        </div>
        <div className="grid gap-3 overflow-y-auto px-5 py-4">
          <label><span className={rotulo}>Título</span><input className={campo} maxLength={80} value={f.titulo ?? ''} onChange={(e) => set({ titulo: e.target.value })} placeholder={inimigo ? 'Ex.: Unidade Necrófaga X' : ''} /></label>
          <label><span className={rotulo}>Subtítulo</span><input className={campo} maxLength={80} value={f.subtitulo ?? ''} onChange={(e) => set({ subtitulo: e.target.value })} placeholder={inimigo ? 'Ex.: Batedor' : 'Ex.: Engenheira da Última Cidade'} /></label>
          {inimigo && (
            <label><span className={rotulo}>Raça</span><input className={campo} maxLength={60} list="codice-racas" value={f.grupo ?? ''} onChange={(e) => set({ grupo: e.target.value })} placeholder="Ex.: Necrófagos" />
              <datalist id="codice-racas">{grupos.map((g) => <option key={g} value={g} />)}</datalist></label>
          )}
          <label><span className={rotulo}>Texto</span><textarea className={campo + ' min-h-40'} value={f.texto ?? ''} onChange={(e) => set({ texto: e.target.value })} /></label>
          <div>
            <span className={rotulo}>Imagem</span>
            <div className="flex items-center gap-3">
              {previa && <img src={previa} alt="" className="h-16 w-16 rounded-[3px] object-cover" />}
              <label className="flex cursor-pointer items-center gap-1.5 rounded-[3px] border border-neutral-700 px-3 py-2 font-body text-sm text-neutral-300 hover:text-white">
                <ImagePlus size={15} /> {previa ? 'Trocar' : 'Escolher'}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
              </label>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="w-24"><span className={rotulo}>Ordem</span><input type="number" className={campo} value={f.ordem} onChange={(e) => set({ ordem: Number(e.target.value) || 0 })} /></label>
            <label className="flex items-center gap-2 pb-2 font-body text-sm text-neutral-200">
              <input type="checkbox" checked={f.revelado} onChange={(e) => set({ revelado: e.target.checked })} className="h-4 w-4 accent-amber-400" />
              Revelado para os jogadores
            </label>
          </div>
          {erro && <p className="font-body text-sm text-red-300">{erro}</p>}
        </div>
        <div className="flex items-center gap-2 border-t border-white/5 px-5 py-3">
          {id && <button onClick={remover} disabled={ocupado} className="flex items-center gap-1.5 font-body text-sm text-red-300 hover:text-red-200 disabled:opacity-50"><Trash2 size={14} /> Apagar</button>}
          <button onClick={onFechar} disabled={ocupado} className="ml-auto rounded-full px-4 py-2 font-body text-sm text-neutral-400 hover:text-white">Cancelar</button>
          <button onClick={enviar} disabled={ocupado} className="rounded-full bg-white px-5 py-2 font-body text-sm font-semibold text-neutral-950 disabled:opacity-50">{ocupado ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  )
}

export default function Codice() {
  const { isMestre } = useAuth()
  const [registros, setRegistros] = useState<Registro[] | null>(null)
  const [lores, setLores] = useState<Lore[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [links, setLinks] = useState<Map<string, string>>(new Map())
  const [nivel, setNivel] = useState<Nivel>({ tipo: 'categorias' })
  const [lendo, setLendo] = useState<Registro | null>(null)
  const [editando, setEditando] = useState<Registro | Campos | null>(null)

  const carregar = useCallback(async () => {
    const [lista, l] = await Promise.all([listar(), supabase.rpc('verse_lores')])
    setErro(lista.erro)
    setRegistros(lista.registros)
    setLores((l.data as Lore[] | null) ?? [])
    const caminhos = lista.registros.map((r) => r.imagem).filter((c): c is string => !!c)
    if (caminhos.length) setLinks(new Map(await assinar(caminhos)))
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  const lista = useMemo(() => registros ?? [], [registros])
  const da = (c: Categoria) => lista.filter((r) => r.categoria === c)
  const grupos = useMemo<Grupo[]>(() => {
    const m = new Map<string, Grupo>()
    for (const r of lista.filter((x) => x.categoria === 'inimigos')) {
      const k = r.grupo ?? SEM_RACA
      if (!m.has(k)) m.set(k, { chave: k, nome: r.grupo, itens: [] })
      m.get(k)!.itens.push(r)
    }
    // Raças conhecidas em ordem alfabética; as não identificadas por último.
    return [...m.values()].sort((a, b) => (a.nome === null ? 1 : b.nome === null ? -1 : a.nome.localeCompare(b.nome, 'pt-BR')))
  }, [lista])
  const url = (r?: Registro) => (r?.imagem ? links.get(r.imagem) : undefined)

  const infoCat = (c: CatId) => {
    if (c === 'cronicas') { const hoje = lores.filter(isFresh).length; return { info: `${lores.length} ${lores.length === 1 ? 'história' : 'histórias'}`, novos: hoje } }
    const rs = da(c)
    return { info: `${rs.filter((r) => r.revelado).length} de ${rs.length} ${rs.length === 1 ? 'descoberto' : 'descobertos'}`, novos: rs.filter((r) => r.revelado && ehNovo(r)).length }
  }

  const abrirCategoria = (c: CatId) => setNivel(c === 'cronicas' ? { tipo: 'cronicas' } : c === 'inimigos' ? { tipo: 'grupos' } : { tipo: 'registros', cat: c })
  const voltar = () => setNivel(nivel.tipo === 'registros' && nivel.cat === 'inimigos' ? { tipo: 'grupos' } : { tipo: 'categorias' })
  const titulo = nivel.tipo === 'categorias' ? null
    : nivel.tipo === 'cronicas' ? 'Crônicas'
    : nivel.tipo === 'grupos' ? 'Inimigos'
    : nivel.cat === 'inimigos' ? nomeGrupo(nivel.grupo ?? null) : CATS.find((c) => c.id === nivel.cat)!.nome
  const novoRegistro = (cat: Categoria, grupo?: string | null): Campos => ({ categoria: cat, grupo: grupo ?? '', titulo: '', subtitulo: '', texto: '', ordem: 0, revelado: false })

  const itensRegistros = nivel.tipo === 'registros'
    ? (nivel.cat === 'inimigos' ? grupos.find((g) => g.chave === (nivel.grupo ?? SEM_RACA))?.itens ?? [] : da(nivel.cat))
    : []
  const aberto = !!lendo || !!editando

  return (
    <div className="character-sheet mx-auto max-w-5xl overflow-hidden px-6 py-16">
      <Voltar className="mb-4" />
      <Reveal trigger="mount">
        <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Arquivo da Última Cidade</p>
        <h1 className="font-title text-3xl font-bold text-white">Códice</h1>
        <p className="mt-1 font-body text-sm text-neutral-500">Histórias, personagens, inimigos e lugares do universo. O que ainda não foi descoberto aparece trancado.</p>
      </Reveal>

      {titulo && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button onClick={voltar} className="flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white">
            <ArrowLeft size={14} /> {nivel.tipo === 'registros' && nivel.cat === 'inimigos' ? 'Inimigos' : 'Códice'}
          </button>
          <span className="text-neutral-700">/</span>
          <h2 className="font-title text-xl font-bold text-white">{titulo}</h2>
          {isMestre && (nivel.tipo === 'grupos' || nivel.tipo === 'registros') && (
            <button onClick={() => setEditando(nivel.tipo === 'grupos' ? novoRegistro('inimigos') : novoRegistro(nivel.cat, nivel.cat === 'inimigos' ? nivel.grupo : null))}
              className="ml-auto flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 font-body text-xs text-neutral-200 hover:text-white">
              <Plus size={14} /> Novo registro
            </button>
          )}
        </div>
      )}

      {registros === null && <p className="mt-16 text-center font-body text-sm text-neutral-500">Carregando…</p>}
      {erro && <p className="mt-16 text-center font-body text-sm text-red-300">{erro}</p>}

      {registros && nivel.tipo === 'categorias' && (
        <Carrossel key="categorias" itens={CATS} chave={(c) => c.id} nome={(c) => c.nome} pausado={aberto}
          card={(c, ativo) => { const i = infoCat(c.id); return <CardCategoria c={c} info={i.info} novos={i.novos} ativo={ativo} /> }}
          aoAbrir={(c) => abrirCategoria(c.id)} />
      )}

      {nivel.tipo === 'cronicas' && <Cronicas lores={lores} />}

      {registros && nivel.tipo === 'grupos' && (grupos.length
        ? <Carrossel key="grupos" itens={grupos} chave={(g) => g.chave} nome={(g) => nomeGrupo(g.nome)} pausado={aberto}
            card={(g, ativo) => <CardGrupo g={g} url={url(g.itens.find((r) => r.revelado && r.imagem) ?? (isMestre ? g.itens.find((r) => r.imagem) : undefined))} ativo={ativo} />}
            aoAbrir={(g) => setNivel({ tipo: 'registros', cat: 'inimigos', grupo: g.nome })} />
        : <p className="mt-16 text-center font-body text-sm text-neutral-500">{isMestre ? 'Nenhuma raça ainda. Toque em Novo registro.' : 'Nenhum inimigo catalogado ainda.'}</p>)}

      {registros && nivel.tipo === 'registros' && (itensRegistros.length
        ? <Carrossel key={'r' + nivel.cat + (nivel.grupo ?? '')} itens={itensRegistros} chave={(r) => r.id} nome={(r) => r.titulo ?? 'Não descoberto'} pausado={aberto}
            card={(r, ativo) => <CardRegistro r={r} url={url(r)} ativo={ativo} mestre={isMestre} />}
            aoAbrir={(r) => { if (r.revelado || isMestre) setLendo(r) }} />
        : <p className="mt-16 text-center font-body text-sm text-neutral-500">{isMestre ? 'Nada aqui ainda. Toque em Novo registro.' : 'Nada registrado ainda.'}</p>)}

      {lendo && <Leitura r={lendo} url={url(lendo)} mestre={isMestre} onFechar={() => setLendo(null)} onEditar={() => { setEditando(lendo); setLendo(null) }} />}
      {editando && <Editor inicial={editando} url={'imagem' in editando ? url(editando) : undefined} grupos={grupos.map((g) => g.nome).filter((g): g is string => !!g)}
        onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); void carregar() }} />}
    </div>
  )
}
