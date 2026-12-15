import { useEffect, useState, type ReactNode } from 'react'
import { Compass, Flame, Users, Layers, IdCard } from 'lucide-react'
import GlowCard from '@/components/GlowCard'
import { ELEMENTS, CLASSES, TRAITS } from '@/lib/gameData'

const CATEGORIES = [
  { id: 'visao-geral', label: 'Visão Geral', icon: Compass },
  { id: 'elementos', label: 'Elementos', icon: Flame },
  { id: 'classes', label: 'Classes', icon: Users },
  { id: 'sistema', label: 'Sistema', icon: Layers },
  { id: 'ficha', label: 'Ficha', icon: IdCard },
] as const

type CategoryId = (typeof CATEGORIES)[number]['id']

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="font-title font-semibold text-h3 text-white">{children}</h3>
}

function VisaoGeral() {
  return (
    <div className="max-w-[65ch] space-y-5 font-body text-neutral-300 leading-relaxed">
      <p>
        No ano de 2220, a humanidade alcançou seu ápice civilizacional na chamada{' '}
        <span className="text-white">Era Dourada</span>. Estações espaciais majestosas
        orbitavam planetas distantes, colônias prósperas se espalhavam por luas e asteroides, e o
        sistema solar inteiro vibrava com a atividade humana.
      </p>
      <p>
        Dois anos depois, em 2222, o impensável aconteceu: o núcleo da estação{' '}
        <span className="text-white">Pandora</span> cedeu e explodiu. Da explosão nasceu a{' '}
        <span className="text-white">Matéria Negra</span>, um veneno estelar que se espalhou
        pelo sistema solar e corrompeu mundos inteiros. Estações caíram do céu como estrelas mortas. Colônias
        entraram em colapso total. A humanidade, que havia conquistado as estrelas, viu seu
        império desmoronar em questão de anos.
      </p>
      <p>
        Nos séculos seguintes, a Era das Trevas consumiu o que restou da civilização. Hoje, em{' '}
        <span className="text-white">2476</span>, já se passaram 254 anos da queda. Mas
        não foi apenas a queda tecnológica que transformou o mundo — o cataclismo revelou uma
        verdade oculta: a humanidade nunca esteve sozinha. Alienígenas, seres humanoides e
        criaturas de origens desconhecidas emergiram das sombras, revelando que sempre habitaram
        nosso cosmos, aguardando o momento certo para se manifestar.
      </p>
      <div className="pt-2">
        <SectionTitle>Seu lugar na história: os Vigias Elementalistas</SectionTitle>
        <p className="mt-3">
          Após o cataclismo, a humanidade finalmente começou a se estabilizar e reconstruir. Neste
          mundo fragmentado, onde tecnologia avançada convive com ruínas ancestrais e espécies
          alienígenas disputam territórios com sobreviventes humanos, surge uma classe especial de
          indivíduos: os <span className="text-white">Vigias</span>.
        </p>
        <p className="mt-3">
          Os jogadores são esses Vigias Elementalistas — guardiões escolhidos que portam o poder de
          manipular os elementos primordiais do universo. Cada um controla uma força fundamental da
          natureza através da conversão de energia elemental, tornando-se uma peça essencial no
          delicado equilíbrio entre ordem e caos.
        </p>
        <p className="mt-3">
          De onde vem esse poder: cada Vigia nasce com uma <span className="text-white">afinidade</span>.
          Os elementos são energias próprias do universo, que se manifestam na natureza e nos planetas
          como forças naturais. O elementalista não cria o elemento: ele sintoniza a energia com a
          qual nasceu em afinidade e a conduz.
        </p>
      </div>
    </div>
  )
}

function Elementos() {
  return (
    <div>
      <p className="max-w-[65ch] font-body text-neutral-300 leading-relaxed">
        Existem nove elementos primordiais que os Vigias podem controlar. Cada elemento representa
        conceitos e filosofias únicas, podendo conter variações em suas cores e funcionamento. Oito
        são conhecidos entre os elementalistas. O nono, a{' '}
        <span className="text-white">Lexus</span>, é raríssimo: há quem diga que é mito, que
        ninguém controla a própria luz. É visto como um poder antigo e primordial, e só o mestre o concede.
      </p>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          {ELEMENTS.map((el) => el.gradient && (
            <linearGradient key={el.name} id={`codex-el-${el.name}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={el.gradient[0]} />
              <stop offset="100%" stopColor={el.gradient[el.gradient.length - 1]} />
            </linearGradient>
          ))}
        </defs>
      </svg>
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ELEMENTS.map((el) => (
          <GlowCard key={el.name} gradient={el.gradient} contentClassName="p-5">
            <div className="flex items-center gap-3">
              <el.icon size={22} strokeWidth={1.5} style={el.gradient ? { stroke: `url(#codex-el-${el.name})` } : undefined} className="shrink-0 text-neutral-300" />
              <div className="min-w-0">
                <p className="font-title font-semibold text-h3 leading-tight" style={{ color: el.gradient?.[0] ?? '#fff' }}>{el.name}</p>
                <p className="font-body text-sm text-neutral-400 italic">{el.epithet}</p>
              </div>
            </div>
            <p className="mt-3 font-body text-sm text-neutral-300 leading-relaxed">{el.desc}</p>
            {el.restricted && (
              <p className="mt-3 font-mono text-label uppercase text-neutral-400">Elemento restrito</p>
            )}
          </GlowCard>
        ))}
      </div>
    </div>
  )
}

function Classes() {
  return (
    <div className="text-center">
      <p className="max-w-[65ch] font-body text-neutral-300 leading-relaxed">
        O sistema oferece cinco classes especializadas, cada uma com funções táticas distintas em
        campo.
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {CLASSES.map((c) => (
          <GlowCard key={c.name} contentClassName="p-5">
            <c.icon size={20} strokeWidth={1.5} className="text-violet-300" />
            <p className="mt-3 font-title font-semibold text-white">{c.name}</p>
            <p className="mt-1.5 font-body text-sm text-neutral-400 leading-relaxed">{c.desc}</p>
          </GlowCard>
        ))}
      </div>
    </div>
  )
}

function Sistema() {
  return (
    <div className="space-y-10">
      <div>
        <SectionTitle>Traços</SectionTitle>
        <p className="mt-2 max-w-[65ch] font-body text-sm text-neutral-400 leading-relaxed">
          Os atributos fundamentais que definem as capacidades do personagem. Máximo base de 10
          pontos (pode ultrapassar através de bônus de perícias passivas).
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {TRAITS.map((t) => (
            <GlowCard key={t.name} contentClassName="p-5">
              <p className="font-title font-semibold text-white">{t.name}</p>
              <p className="mt-1.5 font-body text-sm text-neutral-400 leading-relaxed">{t.desc}</p>
            </GlowCard>
          ))}
        </div>
      </div>

      <div>
        <SectionTitle>Sistema de Dados</SectionTitle>
        <p className="mt-2 max-w-[65ch] font-body text-sm text-neutral-400 leading-relaxed">
          O sistema utiliza dados de 20 faces (d20), com mecânicas escalonadas de acordo com os
          valores dos Traços.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {[
            { range: '1–2 pontos', roll: '1d20 normal' },
            { range: '3–5 pontos', roll: 'Vantagem (2d20, melhor resultado)' },
            { range: '6–9 pontos', roll: '3d20' },
            { range: '12+ pontos', roll: '4d20 (apenas com bônus de perícias)' },
          ].map((row) => (
            <GlowCard key={row.range} contentClassName="p-5">
              <p className="font-title font-semibold text-white">{row.range}</p>
              <p className="mt-1.5 font-body text-sm text-neutral-400">{row.roll}</p>
            </GlowCard>
          ))}
        </div>
      </div>

      <div>
        <SectionTitle>Progressão, Energia e Regras Situacionais</SectionTitle>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <GlowCard contentClassName="p-5">
            <p className="font-title font-semibold text-white">Progressão e Experiência</p>
            <ul className="mt-2 space-y-1 font-body text-sm text-neutral-400 leading-relaxed">
              <li>Nível máximo: 125</li>
              <li>Experiência concedida pelo mestre após marcos importantes da campanha</li>
              <li>Crescimento progressivo, baseado na narrativa principal</li>
            </ul>
          </GlowCard>
          <GlowCard contentClassName="p-5">
            <p className="font-title font-semibold text-white">Energia</p>
            <p className="mt-2 font-body text-sm text-neutral-400 leading-relaxed">
              Recurso vital que permite aos Vigias manipularem seus elementos, convertida em
              energia elemental para o uso de habilidades.
            </p>
          </GlowCard>
          <GlowCard contentClassName="p-5">
            <p className="font-title font-semibold text-white">Penalidades</p>
            <p className="mt-2 font-body text-sm text-neutral-400 leading-relaxed">
              Debuffs situacionais do mestre que afetam rolagens — Lentidão, Pavor, Sufocamento e
              outros status negativos contextuais.
            </p>
          </GlowCard>
          <GlowCard contentClassName="p-5">
            <p className="font-title font-semibold text-white">Perícias Passivas</p>
            <p className="mt-2 font-body text-sm text-neutral-400 leading-relaxed">
              Habilidades passivas desbloqueadas ao longo da campanha, distribuídas uniformemente
              entre os jogadores conforme o caminho de cada um.
            </p>
          </GlowCard>
        </div>
      </div>
    </div>
  )
}

function Ficha() {
  const sections = [
    {
      title: 'Informações Básicas',
      items: ['Nome, Classe, Nível', 'Título — como o mundo reconhece o personagem', 'Vulto — aparência física do personagem'],
    },
    {
      title: 'Atributos',
      items: ['Base — pontos de vida e energia máximos', 'Atuais — valores modificáveis durante as sessões'],
    },
    {
      title: 'Economia',
      items: ['Créditos — moeda padrão para aprimoramentos, informações e itens', 'Cifras — moedas raras codificadas para evoluir super habilidades'],
    },
    {
      title: 'Sistema de Habilidades',
      items: ['Habilidades Base — três habilidades iniciais de classe', 'Habilidades Sintéticas — criadas pelos jogadores, sem limite'],
    },
    {
      title: 'Equipamentos',
      items: ['Armadura, Item de Classe, Arma', 'Inventário — slots expansíveis'],
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {sections.map((section) => (
        <GlowCard key={section.title} contentClassName="p-5">
          <p className="font-title font-semibold text-white">{section.title}</p>
          <ul className="mt-2 space-y-1 font-body text-sm text-neutral-400 leading-relaxed">
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </GlowCard>
      ))}
    </div>
  )
}

function readHash(): CategoryId {
  const h = typeof window !== 'undefined' ? window.location.hash.slice(1) : ''
  return (CATEGORIES.find((c) => c.id === h)?.id ?? 'visao-geral') as CategoryId
}

export default function Codex() {
  const [active, setActive] = useState<CategoryId>(readHash)

  // 3.4: cada aba tem link próprio (/codice#elementos) para mandar no Discord.
  useEffect(() => {
    const onHash = () => setActive(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const choose = (id: CategoryId) => {
    setActive(id)
    window.history.replaceState(null, '', id === 'visao-geral' ? window.location.pathname : '#' + id)
  }

  return (
    <div className="px-6 pt-16 pb-24">
      <div className="mx-auto max-w-6xl">
        <div className="fade-up">
          <h1 className="font-title font-bold text-h2 md:text-h1 text-white">Códice</h1>
          <p className="mt-3 max-w-[65ch] font-body text-neutral-300">
            Enciclopédia navegável do universo — construída a partir do manual do jogador de
            Declínio da Luz.
          </p>
        </div>

        <div role="tablist" aria-label="Seções do Códice" className="mt-8 flex gap-1 overflow-x-auto border-b border-neutral-800">
          {CATEGORIES.map((cat) => {
            const on = active === cat.id
            return (
              <button
                key={cat.id}
                role="tab"
                id={'tab-' + cat.id}
                aria-selected={on}
                aria-controls="codex-panel"
                onClick={() => choose(cat.id)}
                className={`-mb-px flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-4 font-body text-sm font-medium transition-colors duration-150 ${
                  on ? 'border-violet-300 text-white' : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <cat.icon size={16} strokeWidth={1.75} aria-hidden />
                {cat.label}
              </button>
            )
          })}
        </div>

        <div key={active} id="codex-panel" role="tabpanel" aria-labelledby={'tab-' + active} className="mt-10 fade-up">
          {active === 'visao-geral' && <VisaoGeral />}
          {active === 'elementos' && <Elementos />}
          {active === 'classes' && <Classes />}
          {active === 'sistema' && <Sistema />}
          {active === 'ficha' && <Ficha />}
        </div>
      </div>
    </div>
  )
}
