import { motion } from 'motion/react'
import CountUp from '@/components/CountUp'
import TextType from '@/components/TextType'
import { DIFFICULTIES } from '@/lib/diceEngine'
import type { RollRecord } from '@/lib/diceFeed'

// Duração da contagem do número (o DiceFeedHost soma o tempo de exibição).
const DICE_ANIM_S = 1.3

// Visual do resultado de uma rolagem. Carregado sob demanda (motion + CountUp +
// TextType só entram no navegador de quem está logado e rola dados).
export default function DiceResult({ roll }: { roll: RollRecord }) {
  const diff = roll.difficulty ? DIFFICULTIES.find((d) => d.id === roll.difficulty) : null
  const color = roll.falha_critica ? '#dc2626' : roll.critico ? '#eab308' : '#f5f5f5'

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/40 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        className="flex flex-col items-center rounded-2xl bg-black/55 px-10 py-6 shadow-2xl ring-1 ring-white/10"
      >
        <p className="font-body text-xs uppercase tracking-[0.25em] text-neutral-300">
          {roll.character_name ?? roll.username}{diff ? ' · ' + diff.label : ''}
        </p>
        <div style={{ color }} className="font-title text-[96px] font-bold leading-none drop-shadow-[0_0_24px_rgba(0,0,0,0.85)]">
          <CountUp from={0} to={roll.total} duration={DICE_ANIM_S} />
        </div>
        <div className="mt-2 flex items-center gap-3">
          <TextType text={[roll.label]} typingSpeed={22} showCursor={false} loop={false} className="font-body text-sm uppercase tracking-wide text-neutral-300" />
          {roll.critico && <span className="rounded border border-amber-400/70 px-1.5 py-0.5 font-body text-[12px] text-amber-300">Sucesso Crítico!</span>}
          {roll.falha_critica && <span className="rounded border border-red-500/70 px-1.5 py-0.5 font-body text-[12px] text-red-300">Falha Crítica!</span>}
        </div>
        {roll.rolls.length > 0 && (
          <p className="mt-2 font-body text-xs text-neutral-400">
            dados: [{roll.rolls.join(', ')}]{roll.modifier !== 0 ? ' · mod ' + (roll.modifier > 0 ? '+' : '') + roll.modifier : ''}
          </p>
        )}
      </motion.div>
    </div>
  )
}
