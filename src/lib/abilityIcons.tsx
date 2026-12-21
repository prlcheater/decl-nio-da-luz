import { useId } from 'react'
import type { IconType } from 'react-icons'
import {
  GiAura, GiBackpack, GiBattleAxe, GiBigWave, GiBiceps, GiBleedingWound, GiBloodySword, GiBoltShield, GiBroadsword, GiBrokenShield,
  GiBurningEmbers, GiChainLightning, GiCheckedShield, GiChestArmor, GiCrossedChains, GiCrossedSwords, GiCrystalBall, GiDarkSquad,
  GiDeathSkull, GiDragonBreath, GiEyeTarget, GiFallDown, GiFireRing, GiFireball, GiFist, GiFlame, GiFrozenOrb, GiGemPendant,
  GiGroundSprout, GiHealing, GiHealthPotion, GiHeartPlus, GiIceBolt, GiIceSpellCast, GiKatana, GiKnockout, GiLeafSwirl,
  GiLightningHelix, GiMagicPalm, GiMagicShield, GiMagicSwirl, GiManacles, GiMechaHead, GiMechaMask, GiMeteorImpact, GiMineExplosion, GiPocketBow,
  GiPoisonBottle, GiPowerLightning, GiPunchBlast, GiRing, GiRobotHelmet, GiRun, GiScreaming, GiShadowFollower, GiShield, GiShoulderArmor,
  GiSkullCrossedBones, GiSpearHook, GiSpellBook, GiSpikedArmor, GiSpikedShield, GiStarSwirl, GiStiletto, GiStonePile,
  GiStoneSpear, GiSunbeams, GiThrownDaggers, GiTornado, GiUpgrade, GiVineWhip, GiWaterSplash, GiWindSlap, GiWingfoot,
} from 'react-icons/gi'
import { gradientColors, gradientId } from '@/lib/iconGradients'

/**
 * Ícones de habilidades e itens (game-icons.net, CC BY 3.0, via react-icons/gi).
 * O id é o que fica salvo no banco (abilities.icon / items.icon). Só os ícones
 * daqui entram no app. Para trocar um ícone, troque o componente, nunca o id.
 */
export const ICON_GROUPS: { label: string; icons: [id: string, label: string, Icon: IconType][] }[] = [
  { label: 'Armas', icons: [
    ['espada', 'Espada', GiBroadsword], ['espadas', 'Espadas cruzadas', GiCrossedSwords], ['katana', 'Katana', GiKatana],
    ['adaga', 'Adaga', GiStiletto], ['facas', 'Facas', GiThrownDaggers], ['machado', 'Machado', GiBattleAxe],
    ['lanca', 'Lança', GiSpearHook], ['arco', 'Arco', GiPocketBow], ['punho', 'Punho', GiFist], ['soco', 'Golpe', GiPunchBlast],
    ['corte', 'Corte sangrento', GiBloodySword],
  ] },
  { label: 'Elementos', icons: [
    ['chama', 'Chama', GiFlame], ['bola-fogo', 'Bola de fogo', GiFireball], ['anel-fogo', 'Anel de fogo', GiFireRing],
    ['brasas', 'Brasas', GiBurningEmbers], ['sopro', 'Sopro de dragão', GiDragonBreath], ['gelo', 'Raio de gelo', GiIceBolt],
    ['orbe-gelo', 'Orbe congelado', GiFrozenOrb], ['nevasca', 'Feitiço de gelo', GiIceSpellCast], ['raio', 'Raio', GiPowerLightning],
    ['corrente', 'Corrente elétrica', GiChainLightning], ['helice', 'Hélice elétrica', GiLightningHelix], ['tornado', 'Tornado', GiTornado],
    ['rajada', 'Rajada de vento', GiWindSlap], ['agua', 'Respingo', GiWaterSplash], ['onda', 'Onda', GiBigWave],
    ['pedras', 'Pedras', GiStonePile], ['lanca-pedra', 'Lança de pedra', GiStoneSpear], ['meteoro', 'Meteoro', GiMeteorImpact],
    ['vinha', 'Vinha', GiVineWhip], ['folhas', 'Folhas', GiLeafSwirl], ['broto', 'Broto', GiGroundSprout],
    ['sombra', 'Sombra', GiShadowFollower], ['trevas', 'Trevas', GiDarkSquad], ['luz', 'Raios de luz', GiSunbeams], ['aura', 'Aura', GiAura],
  ] },
  { label: 'Magia e golpes', icons: [
    ['explosao', 'Explosão', GiMineExplosion], ['espiral', 'Espiral mágica', GiMagicSwirl], ['estrelas', 'Estrelas', GiStarSwirl],
    ['palma', 'Mão mágica', GiMagicPalm], ['grimorio', 'Grimório', GiSpellBook], ['cristal', 'Bola de cristal', GiCrystalBall],
    ['grito', 'Grito', GiScreaming], ['nocaute', 'Nocaute', GiKnockout],
  ] },
  { label: 'Suporte e estados', icons: [
    ['cura', 'Cura', GiHealing], ['coracao', 'Vida', GiHeartPlus], ['pocao', 'Poção', GiHealthPotion],
    ['escudo', 'Escudo', GiCheckedShield], ['escudo-magico', 'Escudo mágico', GiMagicShield], ['escudo-raio', 'Escudo elétrico', GiBoltShield],
    ['escudo-espinhos', 'Escudo de espinhos', GiSpikedShield], ['forca', 'Força', GiBiceps], ['fortalecer', 'Fortalecer', GiUpgrade],
    ['quebra', 'Quebrar defesa', GiBrokenShield], ['queda', 'Derrubar', GiFallDown], ['correntes', 'Correntes', GiCrossedChains],
    ['algemas', 'Prender', GiManacles], ['veneno', 'Veneno', GiPoisonBottle], ['sangramento', 'Sangramento', GiBleedingWound],
    ['caveira', 'Caveira', GiSkullCrossedBones], ['morte', 'Morte', GiDeathSkull], ['mira', 'Mira', GiEyeTarget],
    ['corrida', 'Corrida', GiRun], ['agilidade', 'Agilidade', GiWingfoot],
  ] },
  { label: 'Invocações', icons: [
    ['unidade', 'Unidade', GiMechaHead], ['unidade-tatica', 'Unidade tática', GiRobotHelmet], ['unidade-suprema', 'Unidade suprema', GiMechaMask],
  ] },
  { label: 'Equipamento', icons: [
    ['armadura', 'Armadura', GiChestArmor], ['armadura-espinhos', 'Armadura de espinhos', GiSpikedArmor], ['ombreira', 'Ombreira', GiShoulderArmor],
    ['escudo-simples', 'Escudo simples', GiShield], ['anel', 'Anel', GiRing], ['amuleto', 'Amuleto', GiGemPendant], ['bolsa', 'Bolsa', GiBackpack],
  ] },
]

const BY_ID = new Map(ICON_GROUPS.flatMap((g) => g.icons).map(([id, label, Icon]) => [id, { label, Icon }] as const))

/** Ícone padrão pelo tipo do efeito principal (habilidades sem ícone escolhido). */
const DEFAULT_BY_KIND: Record<string, string> = {
  dano: 'espada', cura: 'cura', escudo: 'escudo', buff: 'fortalecer', debuff: 'quebra', controle: 'correntes',
  movimento: 'agilidade', preparacao: 'mira', purificacao: 'luz', invocacao: 'unidade',
}

/** Ícone por nível da invocação: cabeça de mecha, capacete robótico e máscara mecha (4.6.1). No mapa a cor vem do elemento do invocador. */
export const SUMMON_ICON: Record<string, { Icon: IconType; color: string; label: string }> = {
  comum: { Icon: GiMechaHead, color: '#cbd5e1', label: 'Comum' },
  especial: { Icon: GiRobotHelmet, color: '#a78bfa', label: 'Especial' },
  suprema: { Icon: GiMechaMask, color: '#fbbf24', label: 'Suprema' },
}
/** Ícone padrão por espaço de equipamento. */
const DEFAULT_BY_SLOT: Record<string, string> = { arma: 'espada', armadura: 'armadura', item_classe: 'amuleto', bolsa: 'bolsa' }

export function iconFor(id: string | null | undefined, fallback: { kind?: string | null; slot?: string | null } = {}) {
  return BY_ID.get(id ?? '') ?? BY_ID.get(DEFAULT_BY_KIND[fallback.kind ?? ''] ?? DEFAULT_BY_SLOT[fallback.slot ?? ''] ?? 'espada')!
}

export { gradientColors, gradientId, IconGradientDefs } from '@/lib/iconGradients'

/** Ícone com o gradiente do elemento, num quadrado escuro com a borda na cor do elemento. */
export function GameIcon({ icon, element, kind, slot, size = 'md', className = '', cores }: {
  icon: string | null | undefined
  element?: string | null
  kind?: string | null
  slot?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
  /** Cor própria da ficha (ex.: Veigas): vale no lugar do gradiente do elemento. */
  cores?: [string, string] | null
}) {
  const { Icon, label } = iconFor(icon, { kind, slot })
  const proprio = useId()
  const [a] = cores ?? gradientColors(element)
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-xl'
  const px = size === 'sm' ? 18 : size === 'lg' ? 32 : 24
  return (
    <span
      title={label}
      className={'inline-flex shrink-0 items-center justify-center border bg-neutral-950 ' + box + ' ' + className}
      style={{ borderColor: a + '66', boxShadow: `inset 0 0 12px ${a}22` }}
    >
      {cores && <svg width="0" height="0" className="absolute" aria-hidden><defs><linearGradient id={proprio} x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor={cores[0]} /><stop offset="100%" stopColor={cores[1]} /></linearGradient></defs></svg>}
      <Icon size={px} style={{ fill: `url(#${cores ? proprio : gradientId(element)})` }} aria-hidden />
    </span>
  )
}

/** Primeiro elemento de uma definição de habilidade (ou null). */
export function abilityElement(definition: { effects?: { element?: string | null }[] } | null | undefined): string | null {
  return definition?.effects?.find((e) => e.element)?.element ?? null
}
