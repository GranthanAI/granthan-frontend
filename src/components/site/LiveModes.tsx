import { useEffect, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { LIVE_MODES, LIVE_QUESTION } from '@/content/home'
import { cn } from '@/lib/utils'

const STEP_MS = 5000

/**
 * A small product preview of custom modes: the same question, answered the way each mode asks. It moves to the next
 * mode by itself, and stops while the pointer or keyboard is on it, or for people who ask for reduced motion.
 * Sample data only.
 */
export function LiveModes({ className }: { className?: string }) {
  const [on, setOn] = useState(0)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setOn((i) => (i + 1) % LIVE_MODES.length), STEP_MS)
    return () => clearTimeout(t)
  }, [on, held])
  const mode = LIVE_MODES[on]!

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
        <div className="border-b border-line bg-surface px-4 py-3.5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-3">
            <Wand2 className="size-3.5 text-accent" aria-hidden /> Your custom modes
          </p>
          <div className="flex flex-wrap gap-2">
            {LIVE_MODES.map((m, i) => (
              <button
                key={m.name}
                type="button"
                aria-pressed={i === on}
                onClick={() => setOn(i)}
                className={cn(
                  'min-h-9 rounded-full px-3.5 text-[0.8125rem] font-medium transition-colors duration-300',
                  i === on ? 'bg-accent text-accent-ink' : 'bg-raised text-ink-2 shadow-[0_0_0_1px_var(--line)] hover:text-ink',
                )}
              >
                {m.name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3.5 p-5 text-[0.9375rem] leading-relaxed">
          <p className="max-w-[88%] self-end rounded-[18px] rounded-br-[4px] bg-surface-2 px-4 py-2.5">{LIVE_QUESTION}</p>
          <div key={on} className="live-turn flex min-h-[232px] flex-col gap-3.5">
            <p className="rounded-xl border border-dashed border-accent/50 bg-accent-soft px-3.5 py-2 text-[0.8125rem] text-ink">
              <span className="font-semibold">You told it:</span> {mode.instructions}
            </p>
            {mode.answer.map((p) => (
              <p key={p} className="text-ink">
                {p}
              </p>
            ))}
          </div>
        </div>
      </div>
      <p className="relative mt-3 text-center text-xs text-ink-3">Sample answers</p>
    </div>
  )
}
