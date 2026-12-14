import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import TextType from '@/components/TextType'
import { DIFFICULTIES } from '@/lib/diceEngine'
import type { RollRecord } from '@/lib/diceFeed'

// 3.1: contagem curta e com fim exato (a mola antiga se arrastava nos últimos
// números e o jogador lia o valor errado). O DiceFeedHost soma o tempo de exibição.
export const DICE_ANIM_MS = 450

/** Conta de 0 até `to` em DICE_ANIM_MS (desacelerando) e crava o valor final. */
function QuickCount({ to }: { to: number }) {
  const [n, setN] = useState(0)
  const [done, setDone] = useState(false)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / DICE_ANIM_MS)
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
      else setDone(true)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return (
    <motion.span className="inline-block" animate={done ? { scale: [1, 1.15, 1] } : undefined} transition={{ duration: 0.25 }}>
      {done ? to : n}
    </motion.span>
  )
}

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
        <div style={{ color }} className="font-title text-[96px] font-bold leading-none">
          <QuickCount to={roll.total} />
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
