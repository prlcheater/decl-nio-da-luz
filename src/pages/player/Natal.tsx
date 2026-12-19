import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/lib/AuthContext'
import { supabase } from '@/lib/supabase'
import NatalJogo from '@/components/natal/NatalJogo'
import type { Config, Jogador, Papel } from '@/lib/natal/motor'

/** Sem usuário = NPC (Personagens do Mundo). */
interface Ficha { id: string; name: string; portrait_url: string | null; user_id: string | null }
const CHAVE = 'dl-natal-times'

function Opcao({ rotulo, valores, valor, mudar, sufixo = '' }: { rotulo: string; valores: number[]; valor: number; mudar: (v: number) => void; sufixo?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-body text-sm text-neutral-300">{rotulo}</legend>
      <div className="flex gap-1">
        {valores.map((v) => (
          <button key={v} type="button" aria-pressed={v === valor} onClick={() => mudar(v)}
            className={`min-h-10 rounded-md px-3.5 font-title text-sm font-semibold ${v === valor ? 'bg-white text-neutral-900' : 'bg-white/10 text-neutral-300 hover:bg-white/15'}`}>{v}{sufixo}</button>
        ))}
      </div>
    </fieldset>
  )
}

/** Declínio do Natal: o mestre monta os times com as fichas e testa a partida neste aparelho. */
export default function Natal() {
  const { isMestre, loading } = useAuth()
  const [fichas, setFichas] = useState<Ficha[] | null>(null)
  const [erro, setErro] = useState(false)
  const [times, setTimes] = useState<Record<string, Papel>>(() => {
    try { return JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {} } catch { return {} }
  })
  const [config, setConfig] = useState<Config>({ minutos: 10, prender: 2, meta: 5 })
  const [jogadores, setJogadores] = useState<Jogador[] | null>(null)

  useEffect(() => {
    if (!isMestre || jogadores) return // volta da partida: relê as fotos das fichas
    supabase.from('characters').select('id, name, portrait_url, user_id').eq('status', 'active').order('name').then(({ data, error }) => {
      setErro(!!error); setFichas((data as Ficha[]) ?? [])
    })
  }, [isMestre, jogadores])

  if (loading) return null
  if (!isMestre) return <Navigate to="/player" replace />
  if (jogadores) return <NatalJogo jogadores={jogadores} config={config} aoSair={() => setJogadores(null)} />

  const escolher = (id: string, papel: Papel) => setTimes((t) => {
    const novo = { ...t }
    if (novo[id] === papel) delete novo[id]
    else novo[id] = papel
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { /* sem armazenamento: só não lembra */ }
    return novo
  })
  // Só elementalista pode ser Grinch: NPC marcado antes dessa regra fica de fora.
  const papelDe = (f: Ficha) => (times[f.id] === 'grinch' && !f.user_id ? undefined : times[f.id])
  const doTime = (papel: Papel) => (fichas ?? []).filter((f) => papelDe(f) === papel)
  const grinches = doTime('grinch'), ajudantes = doTime('ajudante')
  const prender = Math.min(config.prender, Math.max(1, ajudantes.length)) as 1 | 2
  const pronto = grinches.length > 0 && ajudantes.length > 0
  const comecar = () => {
    setConfig((c) => ({ ...c, prender }))
    setJogadores([...grinches, ...ajudantes].map((f) => ({ id: f.id, nome: f.name, foto: f.portrait_url, papel: times[f.id] })))
  }

  return (
    <div className="min-h-screen bg-[#101830]">
      <div className="mx-auto max-w-3xl px-5 pb-32 pt-8">
        <Link to="/player/mestre" className="inline-flex min-h-10 items-center gap-2 font-body text-sm text-neutral-300 hover:text-white"><ArrowLeft size={16} /> Área do Mestre</Link>
        <h1 className="mt-4 font-title text-3xl font-bold text-white md:text-4xl">Declínio do Natal</h1>
        <p className="mt-2 max-w-xl font-body text-sm text-neutral-300">Escolha quem são os Grinches e quem são os ajudantes do Noel. Só elementalistas podem ser Grinch. Nesta versão de teste, você controla todos neste aparelho.</p>

        <ul className="mt-6 divide-y divide-white/10 border-y border-white/10">
          {fichas?.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2.5">
              <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10">
                {f.portrait_url ? <img src={f.portrait_url} alt="" className="h-full w-full object-cover object-[50%_12%]" /> : <span className="font-title text-sm font-bold text-neutral-300">{f.name.slice(0, 2).toUpperCase()}</span>}
              </span>
              <span className="min-w-0 flex-1 truncate font-title font-semibold text-white">{f.name}</span>
              {([['grinch', 'Grinch', '#1d8a50'], ['ajudante', 'Ajudante', '#c22a40']] as const).map(([papel, rotulo, cor]) => {
                if (papel === 'grinch' && !f.user_id) return null
                const ativo = papelDe(f) === papel
                return (
                  <button key={papel} type="button" aria-pressed={ativo} aria-label={`${f.name}: ${rotulo}`} onClick={() => escolher(f.id, papel)}
                    className={`min-h-10 rounded-md px-3 font-title text-xs font-semibold sm:px-4 sm:text-sm ${ativo ? 'text-white' : 'bg-white/10 text-neutral-400 hover:bg-white/15'}`}
                    style={ativo ? { background: cor } : undefined}>{rotulo}</button>
                )
              })}
            </li>
          ))}
        </ul>
        {!fichas && <p className="py-6 font-body text-sm text-neutral-400">Carregando as fichas…</p>}
        {erro && <p className="py-4 font-body text-sm text-red-300">Não foi possível carregar as fichas. Recarregue a página.</p>}
        {fichas?.length === 0 && !erro && <p className="py-6 font-body text-sm text-neutral-400">Nenhuma ficha ativa.</p>}

        <div className="mt-6 flex flex-wrap gap-x-10 gap-y-5">
          <Opcao rotulo="Duração" valores={[5, 10, 15]} sufixo=" min" valor={config.minutos} mudar={(minutos) => setConfig({ ...config, minutos })} />
          <Opcao rotulo="Ajudantes para prender" valores={[1, 2]} valor={prender} mudar={(v) => setConfig({ ...config, prender: v as 1 | 2 })} />
          <Opcao rotulo="Estragos para os Grinches vencerem" valores={[3, 4, 5]} valor={config.meta} mudar={(meta) => setConfig({ ...config, meta })} />
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-[#101830] py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5">
          <p className="font-body text-sm text-neutral-300">{pronto ? `${grinches.length} Grinch${grinches.length > 1 ? 'es' : ''} contra ${ajudantes.length} ajudante${ajudantes.length > 1 ? 's' : ''}` : 'Escolha pelo menos um de cada lado.'}</p>
          <button type="button" disabled={!pronto} onClick={comecar} className="min-h-11 shrink-0 rounded-lg bg-[#c22a40] px-6 font-title font-semibold text-white disabled:opacity-40">Começar</button>
        </div>
      </div>
    </div>
  )
}
