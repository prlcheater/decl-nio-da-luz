import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, Atom, Hourglass, ImagePlus, Lock, MapPin, MessageSquareText, Pencil, Plus, ScanFace, Skull, Trash2, X, type LucideIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/AuthContext'
import Reveal from '@/components/Reveal'
import HudCorners from '@/components/HudCorners'
import Voltar from '@/components/Voltar'
import Carrossel from '@/components/Carrossel'
import Relatos, { isFresh, type Lore } from '@/components/codice/Relatos'
import { apagar, assinar, ehNovo, listar, salvar, trocarImagem, type Categoria, type Campos, type Registro } from '@/lib/codice'

// Códice dos jogadores: o lugar do conteúdo do universo. Na entrada, os ícones das categorias
// giram numa roda; dentro de cada uma, os registros passam para o lado. Inimigos se dividem por
// raça, Descobertas por tipo e Eventos por era. O mestre escreve e revela; o jogador vê o que foi
// descoberto e, do resto, só que existe. Revelado há menos de 2 dias leva o selo "Novo".

type CatId = 'relatos' | Categoria
type Cat = {
  id: CatId; nome: string; codigo: string; desc: string; icon: LucideIcon; cor: string
  /** Texto do card trancado (o que ainda não foi descoberto). */
  trancado: string
  /** Categoria dividida em grupos (raça, tipo, era): como chamar o grupo. */
  grupo?: { rotulo: string; desconhecido: string; sugestoes: string[]; exemplo: string }
}
const CATS: Cat[] = [
  { id: 'relatos', nome: 'Relatos', codigo: 'ARQ-01', desc: 'As histórias dos elementalistas da mesa.', icon: MessageSquareText, cor: '#fbbf24', trancado: '' },
  { id: 'personagens', nome: 'Indivíduos', codigo: 'ARQ-02', desc: 'Pessoas que movem o universo além da mesa.', icon: ScanFace, cor: '#a78bfa', trancado: 'Identidade desconhecida' },
  { id: 'inimigos', nome: 'Inimigos', codigo: 'ARQ-03', desc: 'Raças e unidades hostis catalogadas.', icon: Skull, cor: '#f87171', trancado: 'Ameaça não catalogada',
    grupo: { rotulo: 'Raça', desconhecido: 'Raça não identificada', sugestoes: [], exemplo: 'Ex.: Necrófagos' } },
  { id: 'locais', nome: 'Locais', codigo: 'ARQ-04', desc: 'Lugares que o grupo registrou.', icon: MapPin, cor: '#34d399', trancado: 'Local não mapeado' },
  { id: 'descobertas', nome: 'Descobertas', codigo: 'ARQ-05', desc: 'Anomalias, fenômenos, ciência, tecnologia e mistérios.', icon: Atom, cor: '#22d3ee', trancado: 'Sinal não decifrado',
    grupo: { rotulo: 'Tipo', desconhecido: 'Tipo não identificado', sugestoes: ['Anomalias', 'Fenômenos', 'Ciência', 'Tecnologia', 'Mistérios'], exemplo: 'Ex.: Anomalias' } },
  { id: 'eventos', nome: 'Eventos', codigo: 'ARQ-06', desc: 'A história do universo, era por era.', icon: Hourglass, cor: '#fb923c', trancado: 'Registro corrompido',
    grupo: { rotulo: 'Era', desconhecido: 'Era desconhecida', sugestoes: [], exemplo: 'Ex.: Era Dourada' } },
]
const cat = (c: CatId) => CATS.find((x) => x.id === c)!
const SEM_GRUPO = '\u0000'

type Nivel = { tipo: 'roda' } | { tipo: 'relatos' } | { tipo: 'grupos'; cat: Categoria } | { tipo: 'registros'; cat: Categoria; grupo?: string | null }
type Grupo = { chave: string; nome: string | null; itens: Registro[] }

function Selo({ children, cor }: { children: ReactNode; cor: string }) {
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

/** Linha de código no topo do card, no estilo de arquivo da Última Cidade. */
function Codigo({ c, n, cor }: { c: Cat; n: number; cor: string }) {
  return <p className="absolute left-3 top-2 z-10 font-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: cor + 'aa' }}>{c.codigo}·{String(n).padStart(3, '0')}</p>
}

function CardRegistro({ r, n, url, ativo, mestre }: { r: Registro; n: number; url?: string; ativo: boolean; mestre: boolean }) {
  const c = cat(r.categoria)
  if (!r.revelado && !mestre) {
    return (
      <Moldura cor="#3f3f46" className="items-center justify-center px-6">
        <Codigo c={c} n={n} cor="#71717a" />
        <Lock size={34} className="text-neutral-600" aria-hidden />
        <p className="mt-4 font-title text-2xl font-bold tracking-[0.3em] text-neutral-600">???</p>
        <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.2em] text-neutral-500">{c.trancado}</p>
      </Moldura>
    )
  }
  return (
    <Moldura cor={r.revelado ? c.cor : '#71717a'}>
      {r.revelado && ehNovo(r) && <Selo cor={c.cor}>Novo</Selo>}
      {!r.revelado && <Selo cor="#a1a1aa">Oculto</Selo>}
      <Capa url={url}>
        <Codigo c={c} n={n} cor={c.cor} />
        {!url && <c.icon size={52} className="absolute inset-0 m-auto text-neutral-800" aria-hidden />}
      </Capa>
      <div className="flex flex-1 flex-col px-5 pb-5">
        <p className="font-title text-lg font-bold text-white">{r.titulo || 'Sem título'}</p>
        {r.subtitulo && <p className="font-mono text-[12px] uppercase tracking-[0.2em]" style={{ color: c.cor }}>{r.subtitulo}</p>}
        <p className="mt-2 line-clamp-4 font-body text-xs leading-relaxed text-neutral-400">{r.texto?.trim() || 'Ainda sem texto.'}</p>
        {ativo && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest" style={{ color: c.cor }}>Toque para ler</span>}
      </div>
    </Moldura>
  )
}

function CardGrupo({ c, g, url, ativo }: { c: Cat; g: Grupo; url?: string; ativo: boolean }) {
  const achados = g.itens.filter((r) => r.revelado).length
  const novos = g.itens.filter((r) => r.revelado && ehNovo(r)).length
  return (
    <Moldura cor={achados ? c.cor : '#3f3f46'}>
      {novos > 0 && <Selo cor={c.cor}>{novos === 1 ? 'Novo' : `${novos} novos`}</Selo>}
      <Capa url={url}>{!url && <c.icon size={56} className="absolute inset-0 m-auto text-neutral-800" aria-hidden />}</Capa>
      <div className="flex flex-1 flex-col items-center px-5 pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">{c.grupo!.rotulo}</p>
        <p className={'font-title text-xl font-bold ' + (g.nome === null ? 'text-neutral-500' : 'text-white')}>{g.nome ?? c.grupo!.desconhecido}</p>
        <p className="mt-1 font-mono text-[12px] uppercase tracking-[0.2em] text-neutral-400">{achados} de {g.itens.length} {g.itens.length === 1 ? 'descoberto' : 'descobertos'}</p>
        {ativo && <span className="mt-auto pt-3 font-mono text-[12px] uppercase tracking-widest" style={{ color: c.cor }}>Toque para abrir</span>}
      </div>
    </Moldura>
  )
}

/** Entrada do Códice: os ícones das categorias girando num anel. Mouse em cima mostra no centro; tocar abre. */
function Roda({ info, onAbrir }: { info: (c: CatId) => { texto: string; novos: number }; onAbrir: (c: CatId) => void }) {
  const [foco, setFoco] = useState<CatId | null>(null)
  const c = foco ? cat(foco) : null
  const R = 42 // raio, em % do lado
  return (
    <div className={'relative mx-auto mt-10 aspect-square w-full max-w-[26rem]' + (foco ? ' codice-pausa' : '')}>
      <div className="absolute inset-[8%] rounded-full border border-dashed transition-colors duration-500" style={{ borderColor: (c?.cor ?? '#52525b') + '66' }} />
      <div className="absolute inset-[28%] rounded-full border border-white/5" />
      <div className="pointer-events-none absolute inset-[24%] flex flex-col items-center justify-center text-center">
        {c ? (
          <>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: c.cor }}>{c.codigo}</p>
            <p className="mt-1 font-title text-xl font-bold text-white">{c.nome}</p>
            <p className="mt-1 font-body text-xs leading-snug text-neutral-400">{c.desc}</p>
            <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500">{info(c.id).texto}</p>
          </>
        ) : (
          <>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">Arquivo</p>
            <p className="mt-1 font-title text-2xl font-bold text-white">Códice</p>
            <p className="mt-1 font-body text-xs text-neutral-500">Escolha um arquivo</p>
          </>
        )}
      </div>
      <div className="codice-roda absolute inset-0">
        {CATS.map((x, i) => {
          const a = (i / CATS.length) * Math.PI * 2 - Math.PI / 2
          const novos = info(x.id).novos
          const ativo = foco === x.id
          return (
            <div key={x.id} className="absolute -ml-8 -mt-8 h-16 w-16" style={{ left: `${50 + R * Math.cos(a)}%`, top: `${50 + R * Math.sin(a)}%` }}>
              <div className="codice-roda-item relative h-full w-full">
                <button type="button" onClick={() => onAbrir(x.id)} onMouseEnter={() => setFoco(x.id)} onMouseLeave={() => setFoco(null)} onFocus={() => setFoco(x.id)} onBlur={() => setFoco(null)}
                  aria-label={`Abrir ${x.nome}`} className="relative flex h-full w-full items-center justify-center rounded-full border bg-[#0c0c0e] transition-transform duration-300 hover:scale-110"
                  style={{ borderColor: x.cor + (ativo ? 'ff' : '66'), boxShadow: `inset 0 0 18px ${x.cor}${ativo ? '44' : '1f'}` }}>
                  <x.icon size={26} style={{ color: x.cor }} aria-hidden />
                  {novos > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[11px] font-bold text-neutral-950" style={{ background: x.cor }}>{novos}</span>}
                </button>
                <p className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-400">{x.nome}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Leitura({ r, url, mestre, onEditar, onFechar }: { r: Registro; url?: string; mestre: boolean; onEditar: () => void; onFechar: () => void }) {
  const c = cat(r.categoria)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label={r.titulo ?? 'Registro'} onClick={onFechar}>
      <div className="lore-open relative flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[4px] border"
        style={{ background: `linear-gradient(#0c0c0e, #0c0c0e) padding-box, linear-gradient(135deg, ${c.cor}, ${c.cor}33) border-box`, borderColor: 'transparent' }}
        onClick={(e) => e.stopPropagation()}>
        <HudCorners color={c.cor} />
        <div className="overflow-y-auto">
          {url && <img src={url} alt="" className="max-h-[45dvh] w-full bg-neutral-950 object-contain" />}
          <div className="px-6 py-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">{c.codigo} · {c.nome}{c.grupo && r.grupo ? ` · ${r.grupo}` : ''}</p>
                <p className="font-title text-2xl font-bold text-white">{r.titulo || 'Sem título'}</p>
                {r.subtitulo && <p className="font-mono text-[12px] uppercase tracking-[0.25em]" style={{ color: c.cor }}>{r.subtitulo}</p>}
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
  const c = cat(f.categoria)
  const opcoes = [...new Set([...grupos, ...(c.grupo?.sugestoes ?? [])])]

  const enviar = async () => {
    if (!f.titulo?.trim()) { setErro('Dê um título.'); return }
    if (c.grupo && !f.grupo?.trim()) { setErro(`Preencha ${c.grupo.rotulo.toLowerCase()}.`); return }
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
          <p className="font-title text-lg font-bold text-white">{id ? 'Editar registro' : 'Novo registro'} · <span style={{ color: c.cor }}>{c.nome}</span></p>
          <button onClick={onFechar} aria-label="Fechar" className="text-neutral-500 hover:text-white"><X size={18} /></button>
        </div>
        <div className="grid gap-3 overflow-y-auto px-5 py-4">
          <label><span className={rotulo}>Título</span><input className={campo} maxLength={80} value={f.titulo ?? ''} onChange={(e) => set({ titulo: e.target.value })} /></label>
          <label><span className={rotulo}>Subtítulo</span><input className={campo} maxLength={80} value={f.subtitulo ?? ''} onChange={(e) => set({ subtitulo: e.target.value })} /></label>
          {c.grupo && (
            <label><span className={rotulo}>{c.grupo.rotulo}</span><input className={campo} maxLength={60} list="codice-grupos" value={f.grupo ?? ''} onChange={(e) => set({ grupo: e.target.value })} placeholder={c.grupo.exemplo} />
              <datalist id="codice-grupos">{opcoes.map((g) => <option key={g} value={g} />)}</datalist></label>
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
  const [nivel, setNivel] = useState<Nivel>({ tipo: 'roda' })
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
  const da = useCallback((c: Categoria) => lista.filter((r) => r.categoria === c), [lista])
  /** Grupos de uma categoria, na ordem do menor "ordem" de cada um (eras em ordem); os sem nome por último. */
  const gruposDe = useCallback((c: Categoria): Grupo[] => {
    const m = new Map<string, Grupo>()
    for (const r of da(c)) {
      const k = r.grupo ?? SEM_GRUPO
      if (!m.has(k)) m.set(k, { chave: k, nome: r.grupo, itens: [] })
      m.get(k)!.itens.push(r)
    }
    const menor = (g: Grupo) => Math.min(...g.itens.map((r) => r.ordem))
    return [...m.values()].sort((a, b) => (a.nome === null ? 1 : b.nome === null ? -1 : menor(a) - menor(b) || a.nome.localeCompare(b.nome, 'pt-BR')))
  }, [da])
  const url = (r?: Registro) => (r?.imagem ? links.get(r.imagem) : undefined)

  const info = (c: CatId) => {
    if (c === 'relatos') return { texto: `${lores.length} ${lores.length === 1 ? 'relato' : 'relatos'}`, novos: lores.filter(isFresh).length }
    const rs = da(c)
    return { texto: `${rs.filter((r) => r.revelado).length} de ${rs.length} ${rs.length === 1 ? 'descoberto' : 'descobertos'}`, novos: rs.filter((r) => r.revelado && ehNovo(r)).length }
  }
  const abrir = (c: CatId) => setNivel(c === 'relatos' ? { tipo: 'relatos' } : cat(c).grupo ? { tipo: 'grupos', cat: c } : { tipo: 'registros', cat: c })
  const dentroDeGrupo = nivel.tipo === 'registros' && !!cat(nivel.cat).grupo
  const voltar = () => setNivel(dentroDeGrupo && nivel.tipo === 'registros' ? { tipo: 'grupos', cat: nivel.cat } : { tipo: 'roda' })
  const atual = nivel.tipo === 'roda' ? null : cat(nivel.tipo === 'relatos' ? 'relatos' : nivel.cat)
  const titulo = !atual ? null : nivel.tipo === 'registros' && dentroDeGrupo ? (nivel.grupo ?? atual.grupo!.desconhecido) : atual.nome
  const novo = (c: Categoria, grupo?: string | null): Campos => ({ categoria: c, grupo: grupo ?? '', titulo: '', subtitulo: '', texto: '', ordem: 0, revelado: false })

  const grupos = nivel.tipo === 'grupos' || nivel.tipo === 'registros' ? gruposDe(nivel.cat) : []
  const itens = nivel.tipo === 'registros'
    ? (dentroDeGrupo ? grupos.find((g) => g.chave === (nivel.grupo ?? SEM_GRUPO))?.itens ?? [] : da(nivel.cat))
    : []
  const aberto = !!lendo || !!editando

  return (
    <div className="character-sheet mx-auto max-w-5xl overflow-hidden px-6 py-16">
      <Voltar className="mb-4" />
      <Reveal trigger="mount">
        <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-neutral-500">Arquivo da Última Cidade</p>
        <h1 className="font-title text-3xl font-bold text-white">Códice</h1>
        <p className="mt-1 font-body text-sm text-neutral-500">Relatos, indivíduos, inimigos, locais, descobertas e eventos do universo. O que ainda não foi descoberto aparece trancado.</p>
      </Reveal>

      {atual && (
        <div className="mt-8 flex flex-wrap items-center gap-3 border-b pb-3" style={{ borderColor: atual.cor + '33' }}>
          <button onClick={voltar} className="flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-widest text-neutral-400 hover:text-white">
            <ArrowLeft size={14} /> {dentroDeGrupo ? atual.nome : 'Códice'}
          </button>
          <span className="text-neutral-700">/</span>
          <atual.icon size={18} style={{ color: atual.cor }} aria-hidden />
          <h2 className="font-title text-xl font-bold text-white">{titulo}</h2>
          <span className="font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: atual.cor + 'aa' }}>{atual.codigo}</span>
          {isMestre && (nivel.tipo === 'grupos' || nivel.tipo === 'registros') && (
            <button onClick={() => setEditando(novo(nivel.cat, nivel.tipo === 'registros' ? nivel.grupo : null))}
              className="ml-auto flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 font-body text-xs text-neutral-200 hover:text-white">
              <Plus size={14} /> Novo registro
            </button>
          )}
        </div>
      )}

      {registros === null && <p className="mt-16 text-center font-body text-sm text-neutral-500">Carregando…</p>}
      {erro && <p className="mt-16 text-center font-body text-sm text-red-300">{erro}</p>}

      {registros && nivel.tipo === 'roda' && <Roda info={info} onAbrir={abrir} />}

      {nivel.tipo === 'relatos' && <Relatos lores={lores} />}

      {registros && nivel.tipo === 'grupos' && atual && (grupos.length
        ? <Carrossel key={'g' + nivel.cat} itens={grupos} chave={(g) => g.chave} nome={(g) => g.nome ?? atual.grupo!.desconhecido} pausado={aberto}
            card={(g, ativo) => <CardGrupo c={atual} g={g} url={url(g.itens.find((r) => r.revelado && r.imagem) ?? (isMestre ? g.itens.find((r) => r.imagem) : undefined))} ativo={ativo} />}
            aoAbrir={(g) => setNivel({ tipo: 'registros', cat: nivel.cat, grupo: g.nome })} />
        : <p className="mt-16 text-center font-body text-sm text-neutral-500">{isMestre ? 'Nada aqui ainda. Toque em Novo registro.' : 'Nada registrado ainda.'}</p>)}

      {registros && nivel.tipo === 'registros' && (itens.length
        ? <Carrossel key={'r' + nivel.cat + (nivel.grupo ?? '')} itens={itens} chave={(r) => r.id} nome={(r) => r.titulo ?? 'Não descoberto'} pausado={aberto}
            card={(r, ativo) => <CardRegistro r={r} n={itens.indexOf(r) + 1} url={url(r)} ativo={ativo} mestre={isMestre} />}
            aoAbrir={(r) => { if (r.revelado || isMestre) setLendo(r) }} />
        : <p className="mt-16 text-center font-body text-sm text-neutral-500">{isMestre ? 'Nada aqui ainda. Toque em Novo registro.' : 'Nada registrado ainda.'}</p>)}

      {lendo && <Leitura r={lendo} url={url(lendo)} mestre={isMestre} onFechar={() => setLendo(null)} onEditar={() => { setEditando(lendo); setLendo(null) }} />}
      {editando && <Editor inicial={editando} url={'imagem' in editando ? url(editando) : undefined} grupos={gruposDe(editando.categoria).map((g) => g.nome).filter((g): g is string => !!g)}
        onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); void carregar() }} />}
    </div>
  )
}
