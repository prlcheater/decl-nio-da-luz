import { Link } from 'react-router-dom'
import { ArrowRight, MessageCircle } from 'lucide-react'
import GlowCard from '@/components/GlowCard'
import { ROADMAP } from '@/lib/gameData'

const DISCORD_URL = 'https://discord.gg/PkgYCgRQAc'

const SEASONS = [
  { label: 'Primeira Temporada', title: 'O Prólogo', status: 'Finalizada', year: '2025', color: '#60a5fa' },
  { label: 'Segunda Temporada', title: 'A Caça', status: 'Iniciada', year: '2026', color: '#c084fc' },
] as const

// 3.4: tudo visível por padrão; só o topo entra com um fade curto.
function Hero() {
  return (
    <section className="px-6 pt-20 pb-20 md:pt-28 md:pb-24">
      <div className="mx-auto max-w-6xl fade-up">
        <h1 className="font-title font-bold text-display uppercase text-white">Declínio da Luz</h1>
        <p className="mt-6 max-w-[52ch] font-body text-lg text-neutral-300">
          RPG de mesa brasileiro de ficção científica: em 2476, restam a Última Cidade e os Vigias Elementalistas.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to="/codice" className="btn-primary">
            Explorar o Códice
            <ArrowRight size={16} strokeWidth={2} />
          </Link>
          <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">
            <MessageCircle size={16} strokeWidth={2} />
            Assistir no Discord
          </a>
        </div>
      </div>
    </section>
  )
}

function RoadmapGrid() {
  return (
    <div className="mt-10">
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          {ROADMAP.map((stop) => (
            <linearGradient key={stop.order} id={`planet-gradient-${stop.order}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={stop.gradient[0]} />
              <stop offset="100%" stopColor={stop.gradient[1]} />
            </linearGradient>
          ))}
        </defs>
      </svg>

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ROADMAP.map((stop) => (
          <li key={stop.order}>
            <GlowCard gradient={stop.gradient} className="h-full" contentClassName="p-5 h-full">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900/60">
                  <stop.icon size={24} strokeWidth={1.5} style={{ stroke: `url(#planet-gradient-${stop.order})` }} />
                </div>
                <div>
                  <span className="font-mono text-label uppercase text-neutral-400">Parada {stop.order}</span>
                  <p className="font-title font-semibold text-h3 text-neutral-100">{stop.place}</p>
                </div>
              </div>
              <p className="mt-3 font-body text-sm text-neutral-400 leading-relaxed">{stop.conflict}</p>
            </GlowCard>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function Home() {
  return (
    <div className="flex flex-col">
      <Hero />

      {/* O UNIVERSO (resumo; o resto mora no Códice) */}
      <section className="px-6 py-20 border-t border-neutral-900">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div>
            <h2 className="font-title font-bold text-h2 text-white">O Universo</h2>
            <p className="mt-5 max-w-[65ch] font-body text-neutral-300 leading-relaxed">
              Em 2222, o núcleo da estação Pandora explodiu e espalhou a{' '}
              <span className="text-white">Matéria Negra</span> pelo sistema solar. Hoje, em{' '}
              <span className="text-white">2476</span>, 254 anos depois, resta a{' '}
              <span className="text-white">Última Cidade</span> e os{' '}
              <span className="text-white">Vigias</span>: elementalistas que nasceram em
              afinidade com as energias do universo e são a última linha contra o colapso.
            </p>
            <Link to="/codice" className="btn-ghost mt-7">
              Conheça o sistema no Códice
              <ArrowRight size={16} strokeWidth={2} />
            </Link>
            <p className="mt-3 font-body text-sm text-neutral-400">Elementos, classes, regras e a história completa do mundo.</p>
          </div>

          <ul className="divide-y divide-neutral-800 border-y border-neutral-800 self-start">
            {SEASONS.map((season) => (
              <li key={season.label} className="flex items-baseline justify-between gap-4 py-5">
                <div>
                  <span className="font-mono text-label uppercase text-neutral-400">{season.label}</span>
                  <p className="mt-1 font-title font-semibold text-h3 text-white">{season.title}</p>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-2 font-body text-sm font-medium" style={{ color: season.color }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: season.color }} aria-hidden />
                    {season.status}
                  </span>
                  <p className="mt-0.5 font-mono text-label text-neutral-500">{season.year}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* PRIMEIRA TEMPORADA: a travessia (lore da temporada fica aqui, não no Códice) */}
      <section className="px-6 py-20 border-t border-neutral-900">
        <div className="mx-auto max-w-6xl">
          <h2 className="font-title font-bold text-h2 text-white">A Travessia entre Mundos</h2>
          <p className="mt-2 font-mono text-label uppercase text-neutral-400">Temporada 1 · Expresso</p>
          <p className="mt-5 max-w-[65ch] font-body text-neutral-300 leading-relaxed">
            Sete paradas, sete mundos corrompidos pela Matéria Negra. A rota que um grupo de
            Vigias percorreu pelo sistema solar em busca de sua origem — e da própria
            sobrevivência da humanidade.
          </p>
          <RoadmapGrid />
        </div>
      </section>

      {/* CONVITE: jogar ou assistir */}
      <section className="px-6 py-24 border-t border-neutral-900">
        <div className="mx-auto max-w-6xl">
          <h2 className="font-title font-bold text-h2 text-white">Venha para a mesa</h2>
          <p className="mt-4 max-w-[65ch] font-body text-neutral-300">
            Torne-se um Vigia e jogue a campanha, ou entre no Discord para assistir às sessões.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to="/player" className="btn-primary">
              Quero ser jogador
              <ArrowRight size={16} strokeWidth={2} />
            </Link>
            <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">
              <MessageCircle size={16} strokeWidth={2} />
              Assistir no Discord
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
