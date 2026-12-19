import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import NatalJogo from '@/components/natal/NatalJogo'
import NatalSetup from '@/components/natal/NatalSetup'
import type { Config, Jogador, Papel } from '@/lib/natal/motor'
import { minhaAba, type Salvo } from '@/lib/natal/rede'

interface Jogo { id: string; status: 'jogando' | 'fim'; jogadores: Jogador[]; config: Config; vencedor: Papel | null }
/** Partida pronta para abrir: com as fotos e, no mestre, o estado salvo. */
interface Aberta { id: string; jogadores: Jogador[]; config: Config; estado: Salvo | null }

const lerSalvo = async (id: string) => ((await supabase.from('natal_estados').select('estado').eq('jogo_id', id).maybeSingle()).data as { estado: Salvo } | null)?.estado ?? null

/** Declínio do Natal: o mestre monta os times e abre; os jogadores entram sozinhos.
 *  Só o aparelho que abriu roda a partida; outra conta de mestre entra como jogador. */
export default function Natal() {
  const { isMestre, loading, session } = useAuth()
  const navegar = useNavigate()
  const eu = session?.user.id ?? null
  const [pronto, setPronto] = useState(false)
  const [online, setOnline] = useState(true)
  const [aberta, setAberta] = useState<Aberta | null>(null)
  const [teste, setTeste] = useState<{ n: number; jogadores: Jogador[]; config: Config } | null>(null)
  const atual = useRef<string | null>(null)
  /** Partida que este aparelho roda. */
  const [mandoEm, setMandoEm] = useState<string | null>(null)

  const ver = useCallback(async () => {
    const { data, error } = await supabase.from('natal_jogos').select('id, status, jogadores, config, vencedor').eq('status', 'jogando').limit(1)
    if (error) { setOnline(false); setPronto(true); return }
    const jogo = (data as Jogo[])[0]
    if (!jogo) {
      // Fechou: com vencedor, a tela de fim continua; encerrada pelo mestre, volta a esperar.
      if (atual.current) {
        const { data: fim } = await supabase.from('natal_jogos').select('vencedor').eq('id', atual.current).maybeSingle()
        if (fim && !fim.vencedor) { atual.current = null; setAberta(null) }
      }
      setPronto(true)
      return
    }
    if (jogo.id === atual.current) return
    atual.current = jogo.id
    const [fotos, salvo] = await Promise.all([
      supabase.rpc('natal_fotos', { p_jogo: jogo.id }),
      isMestre ? lerSalvo(jogo.id) : null,
    ])
    if (atual.current !== jogo.id) return
    const porId = new Map(((fotos.data as { id: string; foto: string | null }[] | null) ?? []).map((f) => [f.id, f.foto]))
    // Recarregou a página de quem rodava: continua rodando.
    if (salvo?.dono === minhaAba()) setMandoEm(jogo.id)
    setAberta({ id: jogo.id, config: jogo.config, jogadores: jogo.jogadores.map((j) => ({ ...j, foto: porId.get(j.id) ?? null })), estado: salvo })
    setPronto(true)
  }, [isMestre])

  useEffect(() => {
    if (loading) return
    void ver()
    const canal = supabase.channel('natal-jogos').on('postgres_changes', { event: '*', schema: 'public', table: 'natal_jogos' }, () => { void ver() }).subscribe()
    // Celular que voltou do bloqueio pode ter perdido o aviso.
    const voltou = () => { if (!document.hidden) void ver() }
    document.addEventListener('visibilitychange', voltou)
    return () => { void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', voltou) }
  }, [loading, ver])

  const largar = useCallback(() => setMandoEm(null), [])

  if (loading || !pronto) return null

  if (teste) {
    return <NatalJogo key={teste.n} jogadores={teste.jogadores} config={teste.config} modo={{ tipo: 'local' }} aoSair={() => setTeste(null)} aoRepetir={() => setTeste({ ...teste, n: teste.n + 1 })} />
  }

  const abrir = async (times: Record<string, Papel>, minutos: number) => {
    const { data, error } = await supabase.rpc('natal_comecar', { p_times: times, p_minutos: minutos })
    if (error) return error.message || 'Não foi possível abrir a partida.'
    setMandoEm(data as string)
    await ver()
    return null
  }

  if (aberta) {
    const meus = aberta.jogadores.filter((j) => j.controle === eu).map((j) => j.id)
    const sair = () => { atual.current = null; setAberta(null) }
    if (isMestre && mandoEm === aberta.id) {
      return <NatalJogo key={aberta.id + ':mestre'} jogadores={aberta.jogadores} config={aberta.config} modo={{ tipo: 'mestre', jogoId: aberta.id, estado: aberta.estado, meus }}
        aoPerder={largar}
        aoSair={() => { void supabase.from('natal_jogos').update({ status: 'fim' }).eq('id', aberta.id).eq('status', 'jogando').then(sair) }}
        aoRepetir={() => { void abrir(Object.fromEntries(aberta.jogadores.map((j) => [j.id, j.papel])), aberta.config.minutos) }} />
    }
    const assumir = async () => {
      const estado = await lerSalvo(aberta.id)
      setAberta((a) => (a?.id === aberta.id ? { ...a, estado } : a))
      setMandoEm(aberta.id)
    }
    return <NatalJogo key={aberta.id} jogadores={aberta.jogadores} config={aberta.config} modo={{ tipo: 'jogador', jogoId: aberta.id, meus }}
      aoSair={() => navegar(isMestre ? '/player/mestre' : '/player')} aoAssumir={isMestre ? () => { void assumir() } : undefined} />
  }

  if (isMestre) return <NatalSetup online={online} aoComecar={abrir} aoTestar={(jogadores, minutos) => setTeste({ n: 1, jogadores, config: { minutos } })} />

  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="text-center">
        <h1 className="font-title text-2xl font-bold">Declínio do Natal</h1>
        <p className="mt-2 font-body text-sm text-neutral-400">O mestre ainda não abriu a partida. Quando abrir, você entra sozinho.</p>
        <Link to="/player" className="mt-6 inline-flex min-h-11 items-center gap-1.5 font-body text-sm text-neutral-300 hover:text-white"><ArrowLeft size={15} /> Voltar</Link>
      </div>
    </div>
  )
}
