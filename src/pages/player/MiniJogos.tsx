import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, TreePine } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import Reveal from '@/components/Reveal'
import MenuTile, { type MenuItem } from '@/components/MenuTile'

// 5.6: menu dos mini jogos, do mestre e dos jogadores. Jogo novo entra nesta lista.
const NATAL = '/player/natal'
const JOGOS: MenuItem[] = [
  { to: NATAL, label: 'Declínio do Natal', desc: 'Grinches contra ajudantes do Noel.', icon: TreePine, code: '01', color: '#f87171' },
]

export default function MiniJogos() {
  const { isMestre, loading } = useAuth()
  const [aberta, setAberta] = useState(false)
  // Avisa no bloco quando o mestre está com uma partida de Natal aberta.
  useEffect(() => {
    const ver = () => { void supabase.from('natal_jogos').select('id').eq('status', 'jogando').limit(1).then(({ data }) => setAberta(!!data?.length)) }
    ver()
    const canal = supabase.channel('natal-aviso').on('postgres_changes', { event: '*', schema: 'public', table: 'natal_jogos' }, ver).subscribe()
    return () => { void supabase.removeChannel(canal) }
  }, [])
  if (loading) return null

  return (
    <div className="character-sheet mx-auto max-w-3xl px-6 py-16">
      <Link to={isMestre ? '/player/mestre' : '/player/painel'} className="mb-4 inline-flex min-h-11 items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
        <ArrowLeft size={14} aria-hidden /> Voltar
      </Link>
      <Reveal trigger="mount">
        <h1 className="font-title text-3xl font-bold text-white">Mini Jogos</h1>
        <p className="mt-1 font-body text-sm text-neutral-500">Partidas rápidas para jogar com a mesa.</p>
      </Reveal>
      <Reveal trigger="mount" delay={60} className="mt-8 grid gap-3 sm:grid-cols-2">
        {JOGOS.map((j) => <MenuTile key={j.to} item={j.to === NATAL && aberta ? { ...j, desc: 'A partida está aberta. Entre!' } : j} />)}
      </Reveal>
    </div>
  )
}
