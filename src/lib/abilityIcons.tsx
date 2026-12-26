import { Suspense, lazy, useId, type CSSProperties } from 'react'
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
 * Os ícones a mais (abilityIconsExtra) só carregam no seletor ou quando aparecem.
 */
export type IconEntry = [id: string, label: string, Icon: IconType, en: string]
export const ICON_GROUPS: { label: string; icons: IconEntry[] }[] = [
  { label: 'Armas', icons: [
    ['espada', 'Espada', GiBroadsword, 'broadsword'], ['espadas', 'Espadas cruzadas', GiCrossedSwords, 'crossed swords'], ['katana', 'Katana', GiKatana, 'katana'],
    ['adaga', 'Adaga', GiStiletto, 'stiletto'], ['facas', 'Facas', GiThrownDaggers, 'thrown daggers'], ['machado', 'Machado', GiBattleAxe, 'battle axe'],
    ['lanca', 'Lança', GiSpearHook, 'spear hook'], ['arco', 'Arco', GiPocketBow, 'pocket bow'], ['punho', 'Punho', GiFist, 'fist'], ['soco', 'Golpe', GiPunchBlast, 'punch blast'],
    ['corte', 'Corte sangrento', GiBloodySword, 'bloody sword'],
  ] },
  { label: 'Elementos', icons: [
    ['chama', 'Chama', GiFlame, 'flame'], ['bola-fogo', 'Bola de fogo', GiFireball, 'fireball'], ['anel-fogo', 'Anel de fogo', GiFireRing, 'fire ring'],
    ['brasas', 'Brasas', GiBurningEmbers, 'burning embers'], ['sopro', 'Sopro de dragão', GiDragonBreath, 'dragon breath'], ['gelo', 'Raio de gelo', GiIceBolt, 'ice bolt'],
    ['orbe-gelo', 'Orbe congelado', GiFrozenOrb, 'frozen orb'], ['nevasca', 'Feitiço de gelo', GiIceSpellCast, 'ice spell cast'], ['raio', 'Raio', GiPowerLightning, 'power lightning'],
    ['corrente', 'Corrente elétrica', GiChainLightning, 'chain lightning'], ['helice', 'Hélice elétrica', GiLightningHelix, 'lightning helix'], ['tornado', 'Tornado', GiTornado, 'tornado'],
    ['rajada', 'Rajada de vento', GiWindSlap, 'wind slap'], ['agua', 'Respingo', GiWaterSplash, 'water splash'], ['onda', 'Onda', GiBigWave, 'big wave'],
    ['pedras', 'Pedras', GiStonePile, 'stone pile'], ['lanca-pedra', 'Lança de pedra', GiStoneSpear, 'stone spear'], ['meteoro', 'Meteoro', GiMeteorImpact, 'meteor impact'],
    ['vinha', 'Vinha', GiVineWhip, 'vine whip'], ['folhas', 'Folhas', GiLeafSwirl, 'leaf swirl'], ['broto', 'Broto', GiGroundSprout, 'ground sprout'],
    ['sombra', 'Sombra', GiShadowFollower, 'shadow follower'], ['trevas', 'Trevas', GiDarkSquad, 'dark squad'], ['luz', 'Raios de luz', GiSunbeams, 'sunbeams'], ['aura', 'Aura', GiAura, 'aura'],
  ] },
  { label: 'Magia e golpes', icons: [
    ['explosao', 'Explosão', GiMineExplosion, 'mine explosion'], ['espiral', 'Espiral mágica', GiMagicSwirl, 'magic swirl'], ['estrelas', 'Estrelas', GiStarSwirl, 'star swirl'],
    ['palma', 'Mão mágica', GiMagicPalm, 'magic palm'], ['grimorio', 'Grimório', GiSpellBook, 'spell book'], ['cristal', 'Bola de cristal', GiCrystalBall, 'crystal ball'],
    ['grito', 'Grito', GiScreaming, 'screaming'], ['nocaute', 'Nocaute', GiKnockout, 'knockout'],
  ] },
  { label: 'Suporte e estados', icons: [
    ['cura', 'Cura', GiHealing, 'healing'], ['coracao', 'Vida', GiHeartPlus, 'heart plus'], ['pocao', 'Poção', GiHealthPotion, 'health potion'],
    ['escudo', 'Escudo', GiCheckedShield, 'checked shield'], ['escudo-magico', 'Escudo mágico', GiMagicShield, 'magic shield'], ['escudo-raio', 'Escudo elétrico', GiBoltShield, 'bolt shield'],
    ['escudo-espinhos', 'Escudo de espinhos', GiSpikedShield, 'spiked shield'], ['forca', 'Força', GiBiceps, 'biceps'], ['fortalecer', 'Fortalecer', GiUpgrade, 'upgrade'],
    ['quebra', 'Quebrar defesa', GiBrokenShield, 'broken shield'], ['queda', 'Derrubar', GiFallDown, 'fall down'], ['correntes', 'Correntes', GiCrossedChains, 'crossed chains'],
    ['algemas', 'Prender', GiManacles, 'manacles'], ['veneno', 'Veneno', GiPoisonBottle, 'poison bottle'], ['sangramento', 'Sangramento', GiBleedingWound, 'bleeding wound'],
    ['caveira', 'Caveira', GiSkullCrossedBones, 'skull crossed bones'], ['morte', 'Morte', GiDeathSkull, 'death skull'], ['mira', 'Mira', GiEyeTarget, 'eye target'],
    ['corrida', 'Corrida', GiRun, 'run'], ['agilidade', 'Agilidade', GiWingfoot, 'wingfoot'],
  ] },
  { label: 'Invocações', icons: [
    ['unidade', 'Unidade', GiMechaHead, 'mecha head'], ['unidade-tatica', 'Unidade tática', GiRobotHelmet, 'robot helmet'], ['unidade-suprema', 'Unidade suprema', GiMechaMask, 'mecha mask'],
  ] },
  { label: 'Equipamento', icons: [
    ['armadura', 'Armadura', GiChestArmor, 'chest armor'], ['armadura-espinhos', 'Armadura de espinhos', GiSpikedArmor, 'spiked armor'], ['ombreira', 'Ombreira', GiShoulderArmor, 'shoulder armor'],
    ['escudo-simples', 'Escudo simples', GiShield, 'shield'], ['anel', 'Anel', GiRing, 'ring'], ['amuleto', 'Amuleto', GiGemPendant, 'gem pendant'], ['bolsa', 'Bolsa', GiBackpack, 'backpack'],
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

/** Ícone do pacote extra: carrega na primeira vez que aparece. Id desconhecido cai no padrão. */
const ExtraIcon = lazy(() => import('./abilityIconsExtra').then((m) => ({
  default: ({ id, kind, slot, size, style }: { id: string; kind?: string | null; slot?: string | null; size: number; style: CSSProperties }) => {
    const { Icon } = m.EXTRA_BY_ID.get(id) ?? iconFor(id, { kind, slot })
    return <Icon size={size} style={style} aria-hidden />
  },
})))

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
  const base = BY_ID.get(icon ?? '')
  const { Icon, label } = base ?? iconFor(icon, { kind, slot })
  const extra = !base && !!icon
  const proprio = useId()
  const [a] = cores ?? gradientColors(element)
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-xl'
  const px = size === 'sm' ? 18 : size === 'lg' ? 32 : 24
  return (
    <span
      title={extra ? icon.replace(/-/g, ' ') : label}
      className={'inline-flex shrink-0 items-center justify-center border bg-neutral-950 ' + box + ' ' + className}
      style={{ borderColor: a + '66', boxShadow: `inset 0 0 12px ${a}22` }}
    >
      {cores && <svg width="0" height="0" className="absolute" aria-hidden><defs><linearGradient id={proprio} x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor={cores[0]} /><stop offset="100%" stopColor={cores[1]} /></linearGradient></defs></svg>}
      {extra
        ? <Suspense fallback={<span style={{ width: px, height: px }} />}><ExtraIcon id={icon} kind={kind} slot={slot} size={px} style={{ fill: `url(#${cores ? proprio : gradientId(element)})` }} /></Suspense>
        : <Icon size={px} style={{ fill: `url(#${cores ? proprio : gradientId(element)})` }} aria-hidden />}
    </span>
  )
}

/** Primeiro elemento de uma definição de habilidade (ou null). */
export function abilityElement(definition: { effects?: { element?: string | null }[] } | null | undefined): string | null {
  return definition?.effects?.find((e) => e.element)?.element ?? null
}
