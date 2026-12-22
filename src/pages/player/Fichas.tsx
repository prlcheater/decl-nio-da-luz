import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Plus, Trash2, UserRound, Users } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import GlowCard from '@/components/GlowCard'
import Voltar from '@/components/Voltar'
import { SecaoInimigos } from '@/pages/player/PainelInimigos'
import { BOTAO_CRIAR, FichasCarregando, SECOES, SecaoCabeca } from '@/components/fichas/Secao'

// 5.9: Fichas do mestre numa página só. A ficha dele, os elementalistas, os NPCs e os
// inimigos, tudo aberto de uma vez (antes eram quatro menus).

type CharacterSummary = { id: string; name: string; title: string | null; level: number; portrait_url: string | null }

const CAMPOS = 'id, name, title, level, portrait_url'

function Retrato({ url }: { url: string | null }) {
  return (
    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-neutral-700 bg-neutral-900">
      {url ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <div className="flex h-full w-full items-center justify-center"><UserRound size={20} strokeWidth={1.25} className="text-neutral-500" /></div>}
    </div>
  )
}

function FichaCard({ character, to, onDeleted }: { character: CharacterSummary; to: string; onDeleted?: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    setDeleting(true)
    const { error } = await supabase.rpc('delete_character_with_login', { p_character_id: character.id })
    setDeleting(false)
    if (!error) onDeleted?.(character.id)
    else setDeleteError('Não foi possível excluir a ficha. Tente novamente.')
  }

  return (
    <GlowCard contentClassName="p-0">
      <div className="p-5">
        <Link to={to} className="flex items-center gap-3">
          <Retrato url={character.portrait_url} />
          <div className="min-w-0">
            <p className="truncate font-title text-lg font-semibold text-neutral-100">{character.name}</p>
            {character.title && <p className="truncate font-body text-xs italic text-neutral-500">{character.title}</p>}
            <p className="mt-0.5 font-body text-xs text-neutral-500">Nível {character.level}</p>
          </div>
        </Link>

        {!onDeleted ? null : <>
          {deleteError && <p role="alert" className="mt-3 text-sm text-red-400">{deleteError}</p>}
          {confirming ? (
            <div className="mt-3 flex items-center gap-2 border-t border-neutral-800 pt-3">
              <span className="font-body text-xs text-neutral-400">Excluir de vez?</span>
              <button onClick={handleDelete} disabled={deleting}
                className="ml-auto rounded bg-red-500/90 px-2.5 py-1 font-body text-xs font-semibold text-white transition-colors duration-300 hover:bg-red-500 disabled:opacity-50">
                {deleting ? '...' : 'Sim'}
              </button>
              <button onClick={() => setConfirming(false)}
                className="rounded border border-neutral-700 px-2.5 py-1 font-body text-xs text-neutral-400 transition-colors duration-300 hover:text-white">
                Não
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirming(true)}
              className="mt-3 flex items-center gap-1.5 border-t border-neutral-800 pt-3 font-body text-xs text-neutral-400 transition-colors duration-300 hover:text-red-400">
              <Trash2 size={12} strokeWidth={1.75} /> Excluir ficha
            </button>
          )}
        </>}
      </div>
    </GlowCard>
  )
}

/** A ficha do próprio mestre (a mesma de "Minha ficha"). Sem excluir: apagaria o login dele. */
function SecaoMinhaFicha({ eu }: { eu: string }) {
  const [ficha, setFicha] = useState<CharacterSummary | null | undefined>(undefined)
  useEffect(() => {
    let cancelado = false
    supabase.from('characters').select(CAMPOS).eq('user_id', eu).eq('status', 'active').maybeSingle()
      .then(({ data }) => { if (!cancelado) setFicha((data as CharacterSummary | null) ?? null) })
    return () => { cancelado = true }
  }, [eu])
  return (
    <SecaoCabeca id="minha-ficha" desc="Vinculada ao acesso de mestre.">
      {ficha === undefined ? <FichasCarregando n={1} altura="h-[88px]" />
        : ficha ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><FichaCard character={ficha} to="/player/ficha" /></div>
        : <Link to="/player/minha-ficha/criar" className={BOTAO_CRIAR + ' w-fit'}><Plus size={15} strokeWidth={2} /> Criar minha ficha</Link>}
    </SecaoCabeca>
  )
}

/** Elementalistas (com login, menos o mestre) ou NPCs (sem login). */
function SecaoPersonagens({ npc, eu }: { npc: boolean; eu: string }) {
  const [characters, setCharacters] = useState<CharacterSummary[] | null>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let cancelado = false
    const query = supabase.from('characters').select(CAMPOS).order('name')
    const filtrada = npc ? query.is('user_id', null) : query.not('user_id', 'is', null).neq('user_id', eu)
    filtrada.then(({ data, error }) => { if (!cancelado) { setLoadError(!!error); setCharacters((data as CharacterSummary[]) ?? []) } })
    return () => { cancelado = true }
  }, [npc, eu])

  return (
    <SecaoCabeca id={npc ? 'npcs' : 'elementalistas'} total={characters?.length}
      desc={npc ? 'Personagens sem login, com todos os recursos da ficha.' : 'Fichas vinculadas aos jogadores.'}
      acao={<Link to={npc ? '/player/mestre/npcs/criar' : '/player/ficha/criar'} className={BOTAO_CRIAR}><Plus size={15} strokeWidth={2} /> {npc ? 'Criar NPC' : 'Criar ficha'}</Link>}>
      {loadError ? <p role="alert" className="text-red-400">Não foi possível carregar as fichas. Recarregue a página.</p>
        : characters === null ? <FichasCarregando />
        : characters.length === 0 ? (
          <div className="border border-dashed border-neutral-800 p-8 text-center">
            <Users size={22} strokeWidth={1.5} className="mx-auto text-neutral-500" />
            <p className="mt-3 font-body text-sm text-neutral-500">Nenhuma ficha cadastrada ainda.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {characters.map((c) => (
              <FichaCard key={c.id} character={c} to={`/player/ficha/${c.id}`} onDeleted={(id) => setCharacters((prev) => (prev ? prev.filter((ch) => ch.id !== id) : prev))} />
            ))}
          </div>
        )}
    </SecaoCabeca>
  )
}

export default function Fichas() {
  const { isMestre, session, loading } = useAuth()
  const { hash } = useLocation()
  // Vindo de uma ficha (Voltar), desce até a seção dela quando a página já tem altura.
  useEffect(() => {
    if (!hash) return
    const t = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 350)
    return () => window.clearTimeout(t)
  }, [hash])

  if (loading) return null
  if (!isMestre || !session) return <Navigate to="/player" replace />
  const eu = session.user.id

  return (
    <div className="character-sheet mx-auto max-w-5xl px-6 py-16">
      <Voltar className="mb-4" />
      <Reveal trigger="mount">
        <h1 className="font-title text-3xl font-bold text-white">Fichas</h1>
        <p className="mt-1 font-body text-sm text-neutral-400">Todas as fichas da mesa numa página.</p>
        <nav aria-label="Seções" className="mt-5 flex flex-wrap gap-2">
          {SECOES.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="flex min-h-9 items-center gap-1.5 border border-neutral-800 bg-neutral-900/80 px-3 font-body text-xs text-neutral-300 transition-colors duration-300 hover:border-neutral-600 hover:text-white">
              <s.icone size={14} strokeWidth={1.75} style={{ color: s.cor }} aria-hidden /> {s.titulo}
            </a>
          ))}
        </nav>
      </Reveal>

      <Reveal trigger="mount" delay={60} className="mt-10 flex flex-col gap-12">
        <SecaoMinhaFicha eu={eu} />
        <SecaoPersonagens npc={false} eu={eu} />
        <SecaoPersonagens npc eu={eu} />
        <SecaoInimigos />
      </Reveal>
    </div>
  )
}
