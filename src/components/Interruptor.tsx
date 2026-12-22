import { useState } from 'react'
import { useMenus, type ChaveMenu } from '@/lib/menus'

/** Chave no canto de cima à direita dos blocos do mestre: ligada, os jogadores veem. */
export default function Interruptor({ chave, nome }: { chave: ChaveMenu; nome: string }) {
  const menus = useMenus()
  const [erro, setErro] = useState<string | null>(null)
  const ligado = menus.valores[chave]
  const titulo = !menus.online ? 'Rode o patch 46 no Supabase para escolher o que os jogadores veem'
    : erro ? 'Não salvou: ' + erro : ligado ? 'Os jogadores veem. Toque para esconder.' : 'Escondido dos jogadores. Toque para mostrar.'
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={`${nome}: mostrar para os jogadores`} title={titulo}
      disabled={!menus.carregado || !menus.online}
      onClick={async () => { setErro(await menus.mudar(chave, !ligado)) }}
      className="menu-chave absolute right-1 top-1 z-10 grid h-9 w-12 place-items-center disabled:cursor-not-allowed disabled:opacity-40">
      <span className="relative block h-[18px] w-[34px] overflow-hidden rounded-full bg-neutral-700">
        <span className="absolute inset-0 rounded-full bg-emerald-500 transition-opacity duration-200" style={{ opacity: ligado ? 1 : 0 }} />
        <span className={'menu-chave-bola absolute left-[2px] top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow ' + (ligado ? 'translate-x-4' : 'translate-x-0')} />
      </span>
      {erro && <span className="absolute -bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-red-400" />}
    </button>
  )
}
