import { useEffect, useState } from 'react'
import { GitBranch } from 'lucide-react'
import { LIVE_THREAD } from '@/content/home'
import { cn } from '@/lib/utils'

const STEP_MS = 5000
// where each node sits in the map, as % of its height; the lines end at the same places
const TOP = [50, 20, 80]

/**
 * A small product preview of branching: one conversation, two branches of it, and the map of where you are. It moves to
 * the next branch by itself, and stops while the pointer or keyboard is on it, or for people who ask for reduced
 * motion. Sample data only.
 */
export function LiveThread({ className }: { className?: string }) {
  const [on, setOn] = useState(0)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setOn((i) => (i + 1) % LIVE_THREAD.length), STEP_MS)
    return () => clearTimeout(t)
  }, [on, held])
  const turn = LIVE_THREAD[on]!

  return (
    <div
      className={cn('relative text-left', className)}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div aria-hidden className="pointer-events-none absolute -inset-8 rounded-[48px] bg-accent/15 blur-3xl" />
      <div className="relative overflow-hidden rounded-[24px] border border-line bg-raised shadow-[0_30px_70px_-30px_rgb(20_16_60/0.45)]">
        <div className="relative h-36 border-b border-line bg-surface">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
            {[1, 2].map((i) => (
              <path
                key={i}
                d={`M22 50H36C52 50 48 ${TOP[i]} 66 ${TOP[i]}H82`}
                vectorEffect="non-scaling-stroke"
                className={cn(on === i ? 'thread-lit live-flow' : 'thread-line')}
              />
            ))}
          </svg>
          {LIVE_THREAD.map((n, i) => (
            <button
              key={n.node}
              type="button"
              aria-pressed={i === on}
              onClick={() => setOn(i)}
              className={cn(
                'absolute min-h-9 max-w-[44%] -translate-y-1/2 truncate rounded-full px-3.5 text-[0.8125rem] font-medium transition-colors duration-300',
                i === 0 ? 'left-3' : 'right-3',
                i === on ? 'bg-accent text-accent-ink' : 'bg-raised text-ink-2 shadow-[0_0_0_1px_var(--line)] hover:text-ink',
              )}
              style={{ top: `${TOP[i]}%` }}
            >
              {n.node}
            </button>
          ))}
        </div>
        <div key={on} className="live-turn flex min-h-[248px] flex-col gap-3.5 p-5 text-[0.9375rem] leading-relaxed">
          <p className="flex items-center gap-1.5 text-xs text-ink-3">
            <GitBranch className="size-3.5 text-accent" aria-hidden /> {turn.note}
          </p>
          <p className="max-w-[88%] self-end rounded-[18px] rounded-br-[4px] bg-surface-2 px-4 py-2.5">{turn.question}</p>
          {turn.answer.map((p) => (
            <p key={p} className="text-ink">
              {p}
            </p>
          ))}
        </div>
      </div>
      <p className="relative mt-3 text-center text-xs text-ink-3">Sample conversation</p>
    </div>
  )
}
