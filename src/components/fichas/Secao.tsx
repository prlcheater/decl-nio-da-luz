import type { ReactNode } from 'react'
import { Skull, Sparkles, UserRound, Users, type LucideIcon } from 'lucide-react'

// 5.9: peças comuns às seções da página Fichas.

export const BOTAO_CRIAR = 'flex shrink-0 items-center gap-1.5 rounded-md bg-white px-3.5 py-2 font-body text-sm font-semibold text-neutral-950 transition-colors duration-300 hover:bg-neutral-200'

export const SECOES: { id: string; titulo: string; cor: string; icone: LucideIcon }[] = [
  { id: 'minha-ficha', titulo: 'Minha ficha', cor: '#d4d4d8', icone: UserRound },
  { id: 'elementalistas', titulo: 'Elementalistas', cor: '#a78bfa', icone: Sparkles },
  { id: 'npcs', titulo: 'Personagens do Mundo', cor: '#7dd3fc', icone: Users },
  { id: 'inimigos', titulo: 'Inimigos', cor: '#f87171', icone: Skull },
]
const secao = (id: string) => SECOES.find((s) => s.id === id)!

/** Cabeçalho comum das seções. */
export function SecaoCabeca({ id, desc, total, acao, children }: { id: string; desc: string; total?: number; acao?: ReactNode; children: ReactNode }) {
  const { titulo, cor, icone: Icone } = secao(id)
  return (
    <section id={id} className="scroll-mt-6" aria-labelledby={`${id}-titulo`}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-800 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <Icone size={22} strokeWidth={1.5} style={{ color: cor }} aria-hidden />
          <div className="min-w-0">
            <h2 id={`${id}-titulo`} className="font-title text-xl font-bold text-white">
              {titulo}{total !== undefined && <span className="ml-2 font-mono text-sm font-normal text-neutral-500">{total}</span>}
            </h2>
            <p className="font-body text-xs text-neutral-500">{desc}</p>
          </div>
        </div>
        {acao}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Lugar das fichas enquanto chegam: mesmo tamanho, para a página não pular. */
export function FichasCarregando({ n = 3, altura = 'h-[124px]' }: { n?: number; altura?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: n }, (_, i) => <div key={i} className={`fichas-vazio border border-neutral-900 bg-neutral-900/60 ${altura}`} />)}
    </div>
  )
}

