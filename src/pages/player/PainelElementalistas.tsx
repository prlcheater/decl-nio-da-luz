import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Users, Plus, Trash2, UserRound } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import GlowCard from '@/components/GlowCard'

type CharacterSummary = {
  id: string
  name: string
  title: string | null
  level: number
  portrait_url: string | null
}

function FichaCard({ character, onDeleted }: { character: CharacterSummary; onDeleted: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    setDeleting(true)
    const { error } = await supabase.rpc('delete_character_with_login', { p_character_id: character.id })
    setDeleting(false)
    if (!error) onDeleted(character.id)
    else setDeleteError('Não foi possível excluir a ficha. Tente novamente.')
  }

  return (
    <GlowCard contentClassName="p-0">
      <div className="p-5">
        <Link to={`/player/ficha/${character.id}`} className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-neutral-700 bg-neutral-900">
            {character.portrait_url ? (
              <img src={character.portrait_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center"><UserRound size={20} strokeWidth={1.25} className="text-neutral-500" /></div>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-title font-semibold text-lg text-neutral-100">{character.name}</p>
            {character.title && <p className="truncate font-body text-xs italic text-neutral-500">{character.title}</p>}
            <p className="mt-0.5 font-body text-xs text-neutral-500">Nível {character.level}</p>
          </div>
        </Link>

        {deleteError && <p role="alert" className="mt-3 text-sm text-red-400">{deleteError}</p>}
        {confirming ? (
          <div className="mt-3 flex items-center gap-2 border-t border-neutral-800 pt-3">
            <span className="font-body text-xs text-neutral-400">Excluir de vez?</span>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="ml-auto rounded bg-red-500/90 px-2.5 py-1 font-body text-xs font-semibold text-white transition-colors duration-300 hover:bg-red-500 disabled:opacity-50"
            >
              {deleting ? '...' : 'Sim'}
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="rounded border border-neutral-700 px-2.5 py-1 font-body text-xs text-neutral-400 transition-colors duration-300 hover:text-white"
            >
              Não
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="mt-3 flex items-center gap-1.5 border-t border-neutral-800 pt-3 font-body text-xs text-neutral-400 transition-colors duration-300 hover:text-red-400"
          >
            <Trash2 size={12} strokeWidth={1.75} />
            Excluir ficha
          </button>
        )}
      </div>
    </GlowCard>
  )
}

export default function PainelElementalistas({ npc = false }: { npc?: boolean }) {
  const { isMestre } = useAuth()
  const [characters, setCharacters] = useState<CharacterSummary[] | null>(null)

  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    if (!isMestre) return
    setCharacters(null)
    setLoadError(false)
    let cancelled = false
    const query = supabase
      .from('characters')
      .select('id, name, title, level, portrait_url')
      .order('name')
    const filtered = npc ? query.is('user_id', null) : query.not('user_id', 'is', null)
    filtered.then(({ data, error }) => { if (!cancelled) { setLoadError(!!error); setCharacters(data ?? []) } })
    return () => { cancelled = true }
  }, [isMestre, npc])

  if (!isMestre) return <Navigate to="/player" replace />

  return (
    <div className="character-sheet mx-auto max-w-[96rem] px-4 sm:px-8 py-16">
      <Reveal trigger="mount" className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-title font-bold text-3xl">{npc ? 'Personagens do Mundo (NPCs)' : 'Elementalistas'}</h1>
          <p className="mt-2 font-body text-neutral-400">{npc ? 'Gerencie personagens sem login, usando todos os recursos da ficha.' : 'Crie, edite ou remova as fichas vinculadas aos jogadores.'}</p>
        </div>
        <Link to="/player/mestre" className="font-body text-xs text-neutral-500 transition-colors duration-300 hover:text-white">
          ← Área do Mestre
        </Link>
      </Reveal>

      <Reveal trigger="mount" delay={80}>
        <Link
          to={npc ? '/player/mestre/npcs/criar' : '/player/ficha/criar'}
          className="mt-6 flex w-fit items-center gap-2 rounded-md bg-white px-4 py-2.5 font-body text-sm font-semibold text-neutral-950 transition-all duration-300 ease-out hover:bg-neutral-200 hover:scale-[1.03]"
        >
          <Plus size={16} strokeWidth={2} />
          {npc ? 'Criar NPC' : 'Criar Ficha'}
        </Link>
      </Reveal>

      <Reveal trigger="mount" delay={140} className="mt-8">
        {loadError ? <p role="alert" className="text-red-400">Não foi possível carregar as fichas. Recarregue a página.</p> : characters === null ? (
          <p className="font-body text-sm text-neutral-500">Carregando...</p>
        ) : characters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-800 p-10 text-center">
            <Users size={22} strokeWidth={1.5} className="mx-auto text-neutral-500" />
            <p className="mt-3 font-body text-sm text-neutral-500">Nenhuma ficha cadastrada ainda.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {characters.map((c) => (
              <FichaCard
                key={c.id}
                character={c}
                onDeleted={(id) => setCharacters((prev) => (prev ? prev.filter((ch) => ch.id !== id) : prev))}
              />
            ))}
          </div>
        )}
      </Reveal>
    </div>
  )
}
