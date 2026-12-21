// SEO por página (o Google roda o JavaScript e lê o título e a descrição de cada rota).
// Ao trocar de domínio, mude SITE_URL e os endereços em index.html, robots.txt e sitemap.xml.
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export const SITE_URL = 'https://decl-nio-da-luz.vercel.app'
const BASE_TITLE = 'Declínio da Luz'
const BASE_DESC = 'Declínio da Luz, RPG de mesa brasileiro: em 2476, restam a Última Cidade e os Vigias Elementalistas. Explore o Códice, crie sua ficha e jogue online.'

const PAGES: Record<string, { title: string; description: string }> = {
  '/': { title: 'Home', description: BASE_DESC },
  '/codice': {
    title: 'Códice',
    description: 'O Códice do Declínio da Luz: elementos, classes, regras e a história completa do mundo do RPG.',
  },
  '/livro': {
    title: 'Livro',
    description: 'O Livro do Declínio da Luz: a narrativa do RPG de mesa de ficção científica, capítulo por capítulo.',
  },
  '/login': { title: 'Entrar', description: BASE_DESC },
  '/player/lores': { title: 'Lores do Verso', description: BASE_DESC },
  '/player/metricas': { title: 'Estatísticas', description: BASE_DESC },
  '/player/natal': { title: 'Declínio do Natal', description: BASE_DESC },
  '/player/mestre/destinos-2': { title: 'Destinos 2.0', description: BASE_DESC },
  '/player/mestre/mapa': { title: 'Destinos', description: BASE_DESC },
  '/player/navegador': { title: 'Destinos', description: BASE_DESC },
}

function setMeta(selector: string, attr: 'content' | 'href', value: string) {
  document.head.querySelector(selector)?.setAttribute(attr, value)
}

/** Atualiza título, descrição, canonical e Open Graph a cada troca de rota. Área logada não é indexada. */
export function RouteMeta() {
  const { pathname } = useLocation()
  useEffect(() => {
    const page = PAGES[pathname]
    const isPrivate = pathname.startsWith('/player')
    const title = page?.title ?? (pathname.startsWith('/player/mestre') ? 'Área do Mestre' : isPrivate ? 'Área do Player' : BASE_TITLE)
    const description = page?.description ?? BASE_DESC
    const url = SITE_URL + (pathname === '/' ? '/' : pathname)
    document.title = title
    setMeta('meta[name="description"]', 'content', description)
    setMeta('meta[name="robots"]', 'content', isPrivate || pathname === '/login' ? 'noindex, nofollow' : 'index, follow')
    setMeta('link[rel="canonical"]', 'href', url)
    setMeta('meta[property="og:title"]', 'content', title)
    setMeta('meta[property="og:description"]', 'content', description)
    setMeta('meta[property="og:url"]', 'content', url)
  }, [pathname])
  return null
}
