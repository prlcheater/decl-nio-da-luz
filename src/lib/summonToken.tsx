import { renderToStaticMarkup } from 'react-dom/server'
import { SUMMON_ICON } from './abilityIcons'

// Peça da invocação no gradiente do elemento de quem invocou, sem fundo, como
// data URL. Gerada uma vez por nível e elemento; a sombra e o brilho entram no VttPiece.
const cache = new Map<string, string>()

export function summonTokenUrl(tier: string | null | undefined, colors: [string, string]): string {
  const key = tier && tier in SUMMON_ICON ? tier : 'comum'
  const id = key + colors.join()
  const hit = cache.get(id)
  if (hit) return hit
  const { Icon } = SUMMON_ICON[key]
  const paths = renderToStaticMarkup(<Icon />).replace(/^<svg[^>]*>|<\/svg>$/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs><g fill="url(#g)">${paths}</g></svg>`
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  cache.set(id, url)
  return url
}
