import { ELEMENTS } from '@/lib/gameData'

// Cor da ficha: o gradiente do elemento, menos para quem tem cor própria (pelo
// primeiro nome, sem acento). Vale na ficha, nas Lores e na cinemática da ultimate.
const PROPRIAS: Record<string, [string, string]> = {
  veigas: ['#E3062C', '#7A0418'], // vermelho escarlate, mais fundo que o de Ignis
}

/** Só as fichas com cor própria; as outras devolvem null. */
export function ownColors(name: string | null | undefined): [string, string] | null {
  const first = (name ?? '').trim().split(/\s+/)[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  return Object.hasOwn(PROPRIAS, first) ? PROPRIAS[first] : null
}

export function sheetColors(name: string | null | undefined, element: string | null | undefined, fallback: [string, string]): [string, string] {
  return ownColors(name) ?? ELEMENTS.find((e) => e.name === element)?.gradient ?? fallback
}
