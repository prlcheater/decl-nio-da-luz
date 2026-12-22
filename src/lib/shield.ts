// 5.11: escudo do inimigo (patch 48). A conta vale no servidor (combat_damage_core);
// aqui ficam as regras da ficha e a mesma conta, para a tela e os testes.
import { ELEMENTS } from '@/lib/gameData'

export type ShieldTipo = 'nenhum' | 'elemental' | 'fisico'
export type ShieldConfig = { shield_tipo: ShieldTipo; shield_elemento: string | null; shield_fraqueza: string | null; shield_max: number }

export const SHIELD_ELEMENTS = ELEMENTS.map((e) => e.name)
export const SHIELD_GRAY: [string, string] = ['#d4d4d4', '#737373']
export const SHIELD_TIPO_LABEL: Record<ShieldTipo, string> = { nenhum: 'Sem escudo', elemental: 'Elemental', fisico: 'Energia' }

/** Sugestão de fraqueza ao escolher o elemento do escudo (o mestre pode trocar). */
export const FRAQUEZA_SUGERIDA: Record<string, string> = {
  Ignis: 'Marine', Marine: 'Élix', 'Élix': 'Granite', Granite: 'Gaia', Gaia: 'Ignis',
  'Glácis': 'Ignis', Galeo: 'Granite', Umbra: 'Lexus', Lexus: 'Umbra',
}

/** Valor sugerido: 30% da vida máxima. */
export const shieldSugerido = (hpMax: number) => Math.max(1, Math.round(hpMax * 0.3))
/** Entre 1 e 3x a vida máxima. */
export const clampShield = (v: number, hpMax: number) => Math.min(Math.max(1, Math.round(hpMax * 3)), Math.max(1, Math.round(Number.isFinite(v) ? v : 0)))

/** Sempre uma combinação que o banco aceita: troca de tipo ou de elemento não deixa buraco. */
export function shieldConfig(tipo: ShieldTipo, hpMax: number, prev?: Partial<ShieldConfig>): ShieldConfig {
  if (tipo === 'nenhum') return { shield_tipo: 'nenhum', shield_elemento: null, shield_fraqueza: null, shield_max: 0 }
  const max = clampShield(prev?.shield_max && prev.shield_max > 0 ? prev.shield_max : shieldSugerido(hpMax), hpMax)
  if (tipo === 'fisico') return { shield_tipo: 'fisico', shield_elemento: null, shield_fraqueza: null, shield_max: max }
  const el = prev?.shield_elemento && SHIELD_ELEMENTS.includes(prev.shield_elemento) ? prev.shield_elemento : 'Ignis'
  const fraq = prev?.shield_fraqueza && prev.shield_fraqueza !== el && SHIELD_ELEMENTS.includes(prev.shield_fraqueza) ? prev.shield_fraqueza : FRAQUEZA_SUGERIDA[el]
  return { shield_tipo: 'elemental', shield_elemento: el, shield_fraqueza: fraq, shield_max: max }
}

/** Quanto do golpe vai ao escudo: fraqueza x2, mesmo elemento x0, energia x0,75; básico (sem elemento) x1. */
export function shieldMult(tipo: ShieldTipo, escudo: string | null, fraqueza: string | null, elemento: string | null): number {
  if (tipo === 'fisico') return 0.75
  if (tipo !== 'elemental' || !elemento) return 1
  if (elemento === fraqueza) return 2
  if (elemento === escudo) return 0
  return 1
}

/** Mesma conta do servidor, depois da resistência e da barreira. */
export function shieldHit(cfg: ShieldConfig, current: number, loss: number, elemento: string | null) {
  if (current <= 0 || cfg.shield_tipo === 'nenhum') return { shield: current, hpLoss: loss, broke: false, immune: false }
  const m = shieldMult(cfg.shield_tipo, cfg.shield_elemento, cfg.shield_fraqueza, elemento)
  if (m === 0) return { shield: current, hpLoss: 0, broke: false, immune: true }
  const eff = Math.round(loss * m)
  const hit = Math.min(current, eff)
  const broke = hit >= current
  return { shield: current - hit, hpLoss: broke ? Math.max(0, Math.round((eff - hit) / m)) : 0, broke, immune: false }
}

export const shieldGradient = (tipo: ShieldTipo | null | undefined, elemento: string | null | undefined): [string, string] =>
  tipo === 'elemental' ? (ELEMENTS.find((e) => e.name === elemento)?.gradient as [string, string] | undefined) ?? SHIELD_GRAY : SHIELD_GRAY
