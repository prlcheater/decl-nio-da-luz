import { useEffect, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import HudCorners from '@/components/HudCorners'
import type { Jogador, Papel } from '@/lib/natal/motor'

/** Sem usuário = NPC (Personagens do Mundo). */
interface Ficha { id: string; name: string; portrait_url: string | null; user_id: string | null }
const CHAVE = 'dl-natal-times'
const DURACOES = [5, 10, 15]
const TIMES: { papel: Papel; titulo: string; dica: string; cor: string; fundo: string }[] = [
  { papel: 'grinch', titulo: 'Grinches', dica: 'Estragam os cinco objetivos ao mesmo tempo. Só elementalistas.', cor: 'text-emerald-400', fundo: 'bg-emerald-400' },
  { papel: 'ajudante', titulo: 'Ajudantes do Noel', dica: 'Consertam em dupla e procuram os Grinches.', cor: 'text-red-400', fundo: 'bg-red-400' },
]
const REGRAS: [string, string][] = [
  ['Consertar', 'Dois ajudantes juntos por 4 s, com o material certo: ingredientes do freezer, chave de fenda da Oficina, estrela do Quarto do Noel, ou agulha e laço da Sala dos Presentes.'],
  ['Renas', 'São duas. Pegue feno no Estábulo: elas vêm até quem tem feno.'],
  ['Prender', 'Dois ajudantes por 3 s. O Grinch aperta F rápido para se soltar. Preso, fica no Porão até o colega soltar ou até 30 s, menos se apertar F.'],
  ['Luz', 'Os Grinches apagam a casa inteira. No Porão, cada religada traz só uma parte de volta.'],
  ['Armadilhas', 'Duas por Grinch. Quem pisa fica preso por 4 s.'],
  ['Esconder', '12 lugares, por até 20 s, só sem ninguém olhando.'],
  ['Cochilo', 'Vigiar parado um objetivo por 15 s dá sono.'],
]

/** Preparação do Declínio do Natal, no mesmo desenho da preparação do combate. */
export default function NatalSetup({ online, aoComecar, aoTestar }: {
  /** O patch 45 já foi rodado? */
  online: boolean
  aoComecar: (times: Record<string, Papel>, minutos: number) => Promise<string | null>
  aoTestar: (jogadores: Jogador[], minutos: number) => void
}) {
  const [fichas, setFichas] = useState<Ficha[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [minutos, setMinutos] = useState(10)
  const [times, setTimes] = useState<Record<string, Papel>>(() => {
    try { return JSON.parse(localStorage.getItem(CHAVE) ?? '{}') ?? {} } catch { return {} }
  })

  useEffect(() => {
    supabase.from('characters').select('id, name, portrait_url, user_id').eq('status', 'active').order('name').then(({ data, error }) => {
      if (error) setErro('Não foi possível carregar as fichas. Recarregue a página.')
      setFichas((data as Ficha[]) ?? [])
    })
  }, [])

  // Só elementalista pode ser Grinch: NPC marcado antes dessa regra fica de fora.
  const papelDe = (f: Ficha) => (times[f.id] === 'grinch' && !f.user_id ? undefined : times[f.id])
  const doTime = (papel: Papel) => (fichas ?? []).filter((f) => papelDe(f) === papel)
  const escolher = (id: string, papel: Papel) => setTimes((t) => {
    const novo = { ...t }
    if (novo[id] === papel) delete novo[id]
    else novo[id] = papel
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { /* sem armazenamento: só não lembra */ }
    return novo
  })
  const grinches = doTime('grinch'), ajudantes = doTime('ajudante')
  const pronto = grinches.length > 0 && ajudantes.length > 0

  async function comecar() {
    setOcupado(true); setErro(null)
    const falha = await aoComecar(Object.fromEntries([...grinches, ...ajudantes].map((f) => [f.id, times[f.id]])), minutos)
    if (falha) { setErro(falha); setOcupado(false) }
  }

  return (
    <div className="vtt-root vtt-setup mx-auto max-w-5xl px-4 py-8">
      <Link to="/player/mini-jogos" className="mb-4 inline-flex items-center gap-1.5 font-body text-xs text-neutral-400 transition-colors hover:text-white">
        <ArrowLeft size={14} /> Voltar
      </Link>
      <h1 className="font-title text-2xl font-bold">Declínio do Natal</h1>
      <p className="mt-2 font-body text-sm text-neutral-400">Toque em quem participa de cada lado. Os tokens usam a foto atual da ficha.</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-8">
          {TIMES.map(({ papel, titulo, dica, cor, fundo }) => (
            <section key={papel} aria-label={titulo}>
              <p className="font-title text-base font-semibold text-white">{titulo} <span className={cor}>({doTime(papel).length})</span></p>
              <p className="mt-0.5 font-body text-xs text-neutral-400">{dica}</p>
              <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-3">
                {fichas?.filter((f) => papel === 'ajudante' || f.user_id).map((f) => {
                  const on = papelDe(f) === papel
                  return (
                    <button key={f.id} type="button" onClick={() => escolher(f.id, papel)} aria-pressed={on} aria-label={`${f.name}: ${papel === 'grinch' ? 'Grinch' : 'Ajudante'}`} title={f.name} className="flex flex-col items-center gap-1.5">
                      <span className={'relative h-16 w-16 rounded-[3px] bg-neutral-900 p-1 transition ' + (on ? 'vtt-pick-on ' + cor : 'text-neutral-400 opacity-55 grayscale hover:opacity-90')}>
                        <span className="block h-full w-full overflow-hidden rounded-[2px]">
                          {f.portrait_url
                            ? <img src={f.portrait_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            : <span className="flex h-full w-full items-center justify-center font-title text-base font-bold text-neutral-400">{f.name.slice(0, 2).toUpperCase()}</span>}
                        </span>
                        <HudCorners color="currentColor" />
                        {on && <span className={'absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-[2px] text-neutral-950 ' + fundo}><Check size={13} strokeWidth={3} /></span>}
                      </span>
                      <span className={'w-full truncate text-center font-body text-[12px] ' + (on ? 'text-white' : 'text-neutral-500')}>{f.name.split(/\s+/)[0]}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
          {!fichas && <p className="font-body text-sm text-neutral-400">Carregando as fichas…</p>}
          {fichas?.length === 0 && !erro && <p className="font-body text-sm text-neutral-400">Nenhuma ficha ativa.</p>}
        </div>

        <div className="flex flex-col gap-6">
          <section>
            <p className="font-title text-base font-semibold text-white">Duração</p>
            <div className="mt-3 flex gap-2">
              {DURACOES.map((v) => (
                <button key={v} type="button" aria-pressed={v === minutos} onClick={() => setMinutos(v)}
                  className={'min-h-10 rounded border px-4 font-body text-sm ' + (v === minutos ? 'border-neutral-300 bg-neutral-800 text-white' : 'border-neutral-700 bg-neutral-900 text-neutral-400 hover:text-white')}>{v} min</button>
              ))}
            </div>
          </section>
          <section>
            <p className="font-title text-base font-semibold text-white">Regras</p>
            <dl className="mt-3 divide-y divide-neutral-800 border-y border-neutral-800">
              {REGRAS.map(([nome, texto]) => (
                <div key={nome} className="grid grid-cols-[88px_1fr] gap-3 py-2.5 font-body text-xs">
                  <dt className="text-neutral-200">{nome}</dt><dd className="text-neutral-400">{texto}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      {erro && <p role="alert" className="mt-6 font-body text-sm text-red-300">{erro}</p>}
      {!online && <p className="mt-6 font-body text-sm text-amber-200">Para jogar online, rode antes o patch 45 no Supabase. O teste neste aparelho já funciona.</p>}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!pronto || !online || ocupado} onClick={comecar} className="min-h-11 rounded bg-white px-5 py-2 font-body text-sm font-semibold text-neutral-950 disabled:opacity-50">
          {ocupado ? 'Abrindo…' : 'Abrir partida para todos'}
        </button>
        <button type="button" disabled={!pronto || ocupado} onClick={() => aoTestar([...grinches, ...ajudantes].map((f) => ({ id: f.id, nome: f.name, foto: f.portrait_url, papel: times[f.id] })), minutos)}
          className="min-h-11 rounded border border-neutral-700 bg-neutral-900 px-5 py-2 font-body text-sm text-neutral-200 disabled:opacity-50">
          Testar sozinho
        </button>
        <p className="font-body text-sm text-neutral-400">{pronto ? `${grinches.length} Grinch${grinches.length > 1 ? 'es' : ''} contra ${ajudantes.length} ajudante${ajudantes.length > 1 ? 's' : ''}` : 'Escolha pelo menos um de cada lado.'}</p>
      </div>
    </div>
  )
}
