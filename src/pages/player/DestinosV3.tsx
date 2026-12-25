import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Voltar from '@/components/Voltar'
import {
  CORES, FILHO, ICONES, apagar, cobrir, coordenadas, criar, linkDaImagem, listar, salvar, trocarImagem, type Local, type Nivel,
} from '@/lib/destinosV3'

// 6.1: Destinos v3 (teste). Destino > setor > subsetor, cada um com a sua imagem de fundo cobrindo a tela.
// O mestre cria, arrasta, escolhe ícone e cor, sobe imagens e revela. Jogador vê só o revelado (patch 51).

const SEM_IMAGEM = { w: 1600, h: 900 }
const ROTULO: Record<Nivel, string> = { destino: 'Destino', setor: 'Setor', subsetor: 'Subsetor' }
const LEGENDA: Record<Nivel, string> = { destino: 'Imagem orbital', setor: 'Reconhecimento de setor', subsetor: 'Subsetor' }
const campo = 'w-full min-h-11 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-base text-neutral-100'

function useImagem(caminho: string | null) {
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null)
  useEffect(() => {
    let vivo = true
    setImg(null)
    if (!caminho) return
    void linkDaImagem(caminho).then((url) => {
      if (!url || !vivo) return
      const i = new Image()
      i.onload = () => { if (vivo) setImg({ url, w: i.naturalWidth, h: i.naturalHeight }) }
      i.src = url
    })
    return () => { vivo = false }
  }, [caminho])
  return img
}

export default function DestinosV3() {
  const { isMestre } = useAuth()
  const [locais, setLocais] = useState<Local[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [atualId, setAtualId] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [painel, setPainel] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    const r = await listar()
    setLocais(r.locais); setErro(r.erro); setCarregado(true)
  }, [])
  useEffect(() => {
    void recarregar()
    const canal = supabase.channel('dv3').on('postgres_changes', { event: '*', schema: 'public', table: 'dv3_locais' }, () => { void recarregar() }).subscribe()
    return () => { void supabase.removeChannel(canal) }
  }, [recarregar])

  const atual = locais.find((l) => l.id === atualId) ?? null
  // O lugar aberto sumiu (apagado ou escondido): volta para a lista.
  useEffect(() => { if (carregado && atualId && !atual) setAtualId(null) }, [carregado, atualId, atual])

  const filhos = useMemo(() => locais.filter((l) => l.pai === (atual?.id ?? null) && (atual ? true : l.nivel === 'destino')), [locais, atual])
  const voltar = () => { setPainel(null); setAberto(null); setAtualId(atual?.pai ?? null) }
  const mudar = (id: string, campos: Partial<Local>) => {
    setLocais((ls) => ls.map((l) => (l.id === id ? { ...l, ...campos } : l)))
    void salvar(id, campos).catch((e: Error) => setErro(e.message))
  }

  if (!carregado) return <div className="fixed inset-0 grid place-items-center bg-[#05070d] font-body text-sm text-neutral-400">Carregando destinos…</div>
  if (!atual) return <Lista destinos={filhos} erro={erro} mestre={isMestre} abrir={setAtualId} criado={(l) => { setLocais((ls) => [...ls, l]); setAtualId(l.id); setEditando(true); setPainel(l.id) }} setErro={setErro} />

  const selecionado = locais.find((l) => l.id === painel) ?? null
  const subsetorAberto = locais.find((l) => l.id === aberto) ?? null
  return (
    <Cena key={atual.id} atual={atual} filhos={filhos} mestre={isMestre} editando={editando}
      tocar={(l) => {
        if (editando) { setPainel(l.id); return }
        if (l.nivel === 'subsetor') setAberto(l.id)
        else setAtualId(l.id)
      }}
      mover={(l, x, y) => mudar(l.id, { x, y })}
      novo={async (x, y) => {
        const nivel = FILHO[atual.nivel]
        if (!nivel) return
        try {
          const l = await criar({ pai: atual.id, nivel, x, y, nome: nivel === 'setor' ? 'Novo setor' : 'Novo subsetor', cor: atual.nivel === 'setor' ? atual.cor : CORES[filhos.length % CORES.length] })
          setLocais((ls) => [...ls, l]); setPainel(l.id)
        } catch (e) { setErro((e as Error).message) }
      }}
      topo={<>
        <Voltar sobre onClick={voltar}>{atual.pai ? 'Voltar' : 'Destinos'}</Voltar>
        {isMestre && <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => setPainel(atual.id)} className="inline-flex min-h-11 items-center gap-2 border border-neutral-800 bg-[#05070d]/80 px-4 font-body text-sm text-neutral-200"><Pencil size={15} aria-hidden />Este {ROTULO[atual.nivel].toLowerCase()}</button>
          {FILHO[atual.nivel] && <button type="button" aria-pressed={editando} onClick={() => { setEditando((v) => !v); setPainel(null) }} className={`inline-flex min-h-11 items-center gap-2 border px-4 font-body text-sm ${editando ? 'border-cyan-300/60 bg-cyan-300/15 text-cyan-100' : 'border-neutral-800 bg-[#05070d]/80 text-neutral-200'}`}>{editando ? 'Concluir edição' : 'Editar'}</button>}
        </div>}
      </>}
      erro={erro}
    >
      {selecionado && isMestre && <Painel local={selecionado} pai={locais.find((l) => l.id === selecionado.pai) ?? null} mudar={mudar} fechar={() => setPainel(null)}
        apagar={async () => {
          if (!window.confirm(`Apagar "${selecionado.nome}" e tudo o que está dentro?`)) return
          try { await apagar(selecionado, locais); setPainel(null); if (selecionado.id === atual.id) setAtualId(atual.pai); await recarregar() } catch (e) { setErro((e as Error).message) }
        }}
        imagem={async (arquivo) => {
          try { const caminho = await trocarImagem(selecionado, arquivo); setLocais((ls) => ls.map((l) => (l.id === selecionado.id ? { ...l, imagem: caminho } : l))) } catch (e) { setErro((e as Error).message) }
        }} />}
      {subsetorAberto && <Ficha local={subsetorAberto} fechar={() => setAberto(null)} />}
    </Cena>
  )
}

/** Tela inicial: os destinos. */
function Lista({ destinos, erro, mestre, abrir, criado, setErro }: { destinos: Local[]; erro: string | null; mestre: boolean; abrir: (id: string) => void; criado: (l: Local) => void; setErro: (e: string) => void }) {
  return (
    <main className="min-h-dvh bg-[#05070d] px-4 pb-16 pt-24 font-body text-neutral-200 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Voltar />
        <p className="mt-6 font-title text-xs uppercase tracking-[0.3em] text-cyan-200/70">Teste</p>
        <h1 className="font-title text-3xl font-bold text-white sm:text-4xl">Destinos v3</h1>
        {erro && <p role="alert" className="mt-4 text-sm text-red-300">{erro}</p>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {destinos.map((d) => <CartaoDestino key={d.id} destino={d} abrir={() => abrir(d.id)} />)}
          {mestre && !erro && (
            <button type="button" onClick={() => void criar({ nivel: 'destino', nome: 'Novo destino', revelado: false }).then(criado, (e: Error) => setErro(e.message))}
              className="flex aspect-video items-center justify-center gap-2 border border-dashed border-neutral-700 text-sm text-neutral-300 hover:border-cyan-300/60">
              <Plus size={16} aria-hidden />Novo destino
            </button>
          )}
        </div>
        {!destinos.length && !mestre && !erro && <p className="mt-6 text-sm text-neutral-500">Nenhum destino revelado ainda.</p>}
      </div>
    </main>
  )
}

function CartaoDestino({ destino, abrir }: { destino: Local; abrir: () => void }) {
  const img = useImagem(destino.imagem)
  return (
    <button type="button" onClick={abrir} className="group relative aspect-video overflow-hidden border border-neutral-800 bg-neutral-950 text-left">
      {img && <img src={img.url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" />}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4">
        <span className="block font-title text-lg font-bold uppercase tracking-[0.12em] text-white">{destino.nome || 'Sem nome'}</span>
        {!destino.revelado && <span className="mt-1 inline-flex items-center gap-1 text-xs text-amber-200"><EyeOff size={12} aria-hidden />Escondido dos jogadores</span>}
      </span>
    </button>
  )
}

/** Um nível em tela cheia: imagem cobrindo tudo, marcadores por cima e, no setor, nuvens no que não foi revelado. */
function Cena({ atual, filhos, mestre, editando, tocar, mover, novo, topo, erro, children }: {
  atual: Local; filhos: Local[]; mestre: boolean; editando: boolean
  tocar: (l: Local) => void; mover: (l: Local, x: number, y: number) => void; novo: (x: number, y: number) => void
  topo: ReactNode; erro: string | null; children?: ReactNode
}) {
  const img = useImagem(atual.imagem)
  const caixa = useRef<HTMLDivElement>(null)
  const [tela, setTela] = useState({ w: 1, h: 1 })
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [arrasto, setArrasto] = useState<{ id: string; x: number; y: number } | null>(null)
  const gesto = useRef<{ tipo: 'pan' | 'marca'; id?: string; sx: number; sy: number; px: number; py: number; moveu: boolean } | null>(null)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(() => setTela({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const g = cobrir(tela, img ?? SEM_IMAGEM, pan)
  // Celular em pé: a imagem sobra dos lados. Abre centrado no meio dos marcadores.
  const centrado = useRef(false)
  useEffect(() => {
    if (centrado.current || tela.w < 2 || (atual.imagem && !img) || !filhos.length) return
    centrado.current = true
    const base = cobrir(tela, img ?? SEM_IMAGEM, { x: 0, y: 0 })
    const cx = filhos.reduce((s, f) => s + f.x, 0) / filhos.length, cy = filhos.reduce((s, f) => s + f.y, 0) / filhos.length
    setPan({ x: tela.w / 2 - (base.ox + cx * base.w), y: tela.h / 2 - (base.oy + cy * base.h) })
  }, [tela, img, filhos, atual.imagem])
  const sobra = g.w - tela.w > tela.w * 0.25 || g.h - tela.h > tela.h * 0.25
  const paraTela = (x: number, y: number) => ({ left: g.ox + x * g.w, top: g.oy + y * g.h })
  const paraMapa = (cx: number, cy: number) => {
    const r = caixa.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (cx - r.left - g.ox) / g.w)), y: Math.min(1, Math.max(0, (cy - r.top - g.oy) / g.h)) }
  }

  const desce = (e: PE, l?: Local) => {
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    gesto.current = { tipo: l ? 'marca' : 'pan', id: l?.id, sx: e.clientX, sy: e.clientY, px: g.px, py: g.py, moveu: false }
  }
  const move = (e: PE) => {
    const s = gesto.current
    if (!s) return
    const dx = e.clientX - s.sx, dy = e.clientY - s.sy
    if (Math.hypot(dx, dy) > 5) s.moveu = true
    if (!s.moveu) return
    if (s.tipo === 'pan') setPan({ x: s.px + dx, y: s.py + dy })
    else if (editando && s.id) setArrasto({ id: s.id, ...paraMapa(e.clientX, e.clientY) })
  }
  const sobe = (e: PE, l?: Local) => {
    const s = gesto.current
    gesto.current = null
    if (!s) return
    if (s.tipo === 'marca' && l) {
      if (s.moveu && editando && arrasto) { mover(l, arrasto.x, arrasto.y); setArrasto(null) }
      else if (!s.moveu) tocar(l)
      return
    }
    if (!s.moveu && editando) { const p = paraMapa(e.clientX, e.clientY); novo(p.x, p.y) }
  }

  // Nuvens só no setor: cobrem tudo, com um buraco em cada subsetor revelado (o jogador nem recebe os outros).
  const nuvens = atual.nivel === 'setor' ? filhos.filter((f) => f.revelado) : null
  const mascara = nuvens?.map((f) => { const p = paraTela(f.x, f.y); return `radial-gradient(circle at ${p.left}px ${p.top}px, transparent 0, transparent 70px, #000 150px)` }).join(', ')
  const NomeIcone = ICONES[atual.icone] ?? ICONES['map-pin']

  return (
    <div ref={caixa} className="dv3-entra fixed inset-0 z-40 touch-none select-none overflow-clip bg-[#05070d] font-body text-neutral-200"
      onPointerDown={(e) => desce(e)} onPointerMove={move} onPointerUp={(e) => sobe(e)} style={{ cursor: editando ? 'crosshair' : 'grab' }}>
      {img && <img src={img.url} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: g.ox, top: g.oy, width: g.w, height: g.h }} />}
      {!img && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#10182a_0%,#05070d_70%)]" />}
      {nuvens && (!mestre || !editando) && (
        <div className="dv3-nuvens pointer-events-none absolute inset-0" style={nuvens.length ? { maskImage: mascara, WebkitMaskImage: mascara, maskComposite: 'intersect', WebkitMaskComposite: 'source-in' } : undefined} />
      )}

      {filhos.map((f) => {
        const pos = arrasto?.id === f.id ? arrasto : f
        const p = paraTela(pos.x, pos.y)
        const Icone = ICONES[f.icone] ?? ICONES['map-pin']
        const cor = f.nivel === 'subsetor' ? atual.cor : f.cor
        return (
          <button key={f.id} type="button" aria-label={f.nome}
            onPointerDown={(e) => desce(e, f)} onPointerMove={move} onPointerUp={(e) => { e.stopPropagation(); sobe(e, f) }}
            className="dv3-marca absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5" style={{ left: p.left, top: p.top, opacity: f.revelado ? 1 : 0.55 }}>
            <span className="grid h-11 w-11 place-items-center rounded-full border-2 bg-[#05070d]/85 shadow-[0_0_24px_rgba(0,0,0,.6)]" style={{ borderColor: cor, color: cor }}><Icone size={20} aria-hidden /></span>
            <span className="whitespace-nowrap bg-[#05070d]/75 px-2 py-0.5 font-title text-[11px] font-semibold uppercase tracking-[0.16em] text-white">{f.nome}{!f.revelado && <EyeOff size={11} className="ml-1 inline align-[-1px] text-amber-200" aria-label="escondido" />}</span>
          </button>
        )
      })}

      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-[#05070d]/90 to-transparent px-4 pb-10 pt-4 sm:px-8" onPointerDown={(e) => e.stopPropagation()}>
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">{topo}</div>
        <div className="mt-4 flex items-center gap-3">
          <NomeIcone size={22} style={{ color: atual.cor }} aria-hidden />
          <div>
            <h1 className="font-title text-2xl font-bold uppercase tracking-[0.14em] text-white sm:text-3xl">{atual.nome || 'Sem nome'}</h1>
            <p className="font-title text-[11px] uppercase tracking-[0.28em] text-neutral-400">{LEGENDA[atual.nivel]} · {coordenadas(atual.x, atual.y)}</p>
          </div>
        </div>
        {editando && <p className="mt-3 text-xs text-cyan-100/80">Toque num espaço vazio para criar um {FILHO[atual.nivel]}. Arraste para mover. Toque num marcador para editar.</p>}
        {!atual.imagem && mestre && <p className="mt-2 text-xs text-amber-200/90">Sem imagem de fundo: use “Este {ROTULO[atual.nivel].toLowerCase()}” para subir uma.</p>}
        {erro && <p role="alert" className="mt-2 text-sm text-red-300">{erro}</p>}
      </div>
      {sobra && !editando && <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center font-title text-[10px] uppercase tracking-[0.24em] text-neutral-400">Arraste para ver o resto do mapa</p>}
      {children}
    </div>
  )
}

/** Mestre: editar o lugar escolhido. */
function Painel({ local, pai, mudar, fechar, apagar, imagem }: {
  local: Local; pai: Local | null; mudar: (id: string, c: Partial<Local>) => void; fechar: () => void; apagar: () => void; imagem: (f: File) => Promise<void>
}) {
  const [nome, setNome] = useState(local.nome)
  const [descricao, setDescricao] = useState(local.descricao)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { setNome(local.nome); setDescricao(local.descricao) }, [local.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const herdaCor = local.nivel === 'subsetor'
  return (
    <aside className="dv3-painel absolute bottom-0 right-0 top-0 z-10 flex w-full max-w-sm flex-col gap-4 overflow-y-auto border-l border-neutral-800 bg-[#070a12]/95 p-5"
      onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between">
        <p className="font-title text-sm font-semibold uppercase tracking-[0.14em] text-neutral-200">{ROTULO[local.nivel]}</p>
        <button type="button" onClick={fechar} aria-label="Fechar" className="grid h-11 w-11 place-items-center text-neutral-400 hover:text-white"><X size={18} /></button>
      </div>
      <label><span className="mb-1.5 block text-sm text-neutral-400">Nome</span>
        <input value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} onBlur={() => nome !== local.nome && mudar(local.id, { nome })} className={campo} /></label>
      <div>
        <p className="mb-1.5 text-sm text-neutral-400">Ícone</p>
        <div className="grid grid-cols-6 gap-1.5">
          {Object.entries(ICONES).map(([id, Icone]) => (
            <button key={id} type="button" aria-label={id} aria-pressed={local.icone === id} onClick={() => mudar(local.id, { icone: id })}
              className={`grid h-11 place-items-center rounded border ${local.icone === id ? 'border-cyan-300 bg-cyan-300/10 text-cyan-100' : 'border-neutral-800 bg-transparent text-neutral-400 hover:text-white'}`}><Icone size={18} aria-hidden /></button>
          ))}
        </div>
      </div>
      {herdaCor
        ? <p className="text-sm text-neutral-500">Cor: a do setor{pai ? ` (${pai.nome})` : ''}.</p>
        : <div>
          <p className="mb-1.5 text-sm text-neutral-400">Cor</p>
          <div className="flex flex-wrap items-center gap-2">
            {CORES.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={local.cor === c} onClick={() => mudar(local.id, { cor: c })} className={`h-9 w-9 rounded-full border-2 ${local.cor === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} />)}
            <input type="color" aria-label="Outra cor" value={local.cor} onChange={(e) => mudar(local.id, { cor: e.target.value })} className="h-9 w-12 cursor-pointer bg-transparent" />
          </div>
        </div>}
      {local.nivel === 'subsetor' && <label><span className="mb-1.5 block text-sm text-neutral-400">Descrição (o que o jogador lê ao abrir)</span>
        <textarea value={descricao} maxLength={2000} rows={5} onChange={(e) => setDescricao(e.target.value)} onBlur={() => descricao !== local.descricao && mudar(local.id, { descricao })} className={campo} /></label>}
      {local.nivel !== 'subsetor' && <label className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border border-neutral-700 px-4 text-sm ${enviando ? 'opacity-50' : ''}`}>
        <ImagePlus size={16} aria-hidden />{enviando ? 'Enviando…' : local.imagem ? 'Trocar imagem de fundo' : 'Subir imagem de fundo'}
        <input type="file" accept="image/*" className="sr-only" disabled={enviando} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setEnviando(true); await imagem(f); setEnviando(false) }} />
      </label>}
      <button type="button" onClick={() => mudar(local.id, { revelado: !local.revelado })} className={`inline-flex min-h-11 items-center justify-center gap-2 border px-4 text-sm ${local.revelado ? 'border-emerald-400/50 text-emerald-200' : 'border-amber-300/50 text-amber-200'}`}>
        {local.revelado ? <><Eye size={16} aria-hidden />Revelado aos jogadores</> : <><EyeOff size={16} aria-hidden />Escondido (toque para revelar)</>}
      </button>
      <button type="button" onClick={apagar} className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 text-sm text-red-300"><Trash2 size={16} aria-hidden />Apagar {ROTULO[local.nivel].toLowerCase()}</button>
    </aside>
  )
}

/** Jogador (e mestre fora da edição): o que se lê ao abrir um subsetor. */
function Ficha({ local, fechar }: { local: Local; fechar: () => void }) {
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-[#05070d]/60 p-4" onPointerDown={(e) => { e.stopPropagation(); fechar() }} onPointerUp={(e) => e.stopPropagation()}>
      <article className="lore-open w-full max-w-md border border-neutral-800 bg-[#070a12]/95 p-6" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-title text-xl font-bold uppercase tracking-[0.12em] text-white">{local.nome}</h2>
          <button type="button" onClick={fechar} aria-label="Fechar" className="grid h-11 w-11 shrink-0 place-items-center text-neutral-400 hover:text-white"><X size={18} /></button>
        </div>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-neutral-300">{local.descricao || 'Ainda sem registro deste lugar.'}</p>
      </article>
    </div>
  )
}
