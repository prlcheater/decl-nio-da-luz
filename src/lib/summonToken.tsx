import { renderToStaticMarkup } from 'react-dom/server'
import { SUMMON_ICON } from './abilityIcons'

// 2.8: imagem do token de invocação (o ícone do nível sobre fundo escuro), como
// data URL para o Konva. Gerada uma vez por nível.
const cache = new Map<string, string>()

export function summonTokenUrl(tier: string | null | undefined): string {
  const key = tier && tier in SUMMON_ICON ? tier : 'comum'
  const hit = cache.get(key)
  if (hit) return hit
  const { Icon, color } = SUMMON_ICON[key]
  const inner = renderToStaticMarkup(<Icon size={76} color={color} />)
    .replace('<svg ', '<svg x="26" y="26" ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" fill="#0d0d14"/>${inner.includes('xmlns=') ? inner : inner.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')}</svg>`
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  cache.set(key, url)
  return url
}
