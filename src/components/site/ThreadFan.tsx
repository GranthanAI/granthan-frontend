import { useEffect, useRef, useState, type RefObject } from 'react'
import { threadPaths } from '@/lib/thread-paths'
import { cn } from '@/lib/utils'

/** The box's size, kept up to date on resize. Zero until it has been laid out. */
function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

export interface ThreadLabel {
  /** the path the label sits on (see threadPaths) */
  id: string
  text: string
}

const SMALL_PX = 760
const DRAW_MS = 2400

/**
 * The hero drawing: a thread that splits into branches, with some branches labelled. Picking a label lights its route.
 * The lit route draws itself once, on first show; reduced motion (the global rule) shows it already drawn.
 */
export function ThreadFan({ labels, initial, label }: { labels: ThreadLabel[]; initial: string; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const { w, h } = useSize(box)
  const [picked, setPicked] = useState(initial)
  const [drawn, setDrawn] = useState(false)
  const ready = w > 0
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setDrawn(true), DRAW_MS)
    return () => clearTimeout(t)
  }, [ready])

  const small = w < SMALL_PX
  const selected = small ? picked.slice(0, 1) : picked
  const paths = ready ? threadPaths(w, h) : []
  const lit = (id: string) => selected.startsWith(id)

  return (
    <div ref={box} role="group" aria-label={label} className="relative mt-4 h-[clamp(330px,40vw,520px)] w-full overflow-hidden">
      {ready && (
        <>
          <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full" aria-hidden>
            {paths.filter((p) => !lit(p.id)).map((p) => <path key={p.id} d={p.d} className="thread-line" />)}
            {paths.filter((p) => lit(p.id)).map((p) => (
              <path key={p.id} d={p.d} pathLength={1} className={cn('thread-lit', !drawn && 'thread-draw')} style={{ animationDelay: `${p.id.length * 0.35}s` }} />
            ))}
          </svg>
          {labels.filter((l) => !small || l.id.length < 2).map((l) => {
            const at = paths.find((p) => p.id === l.id)!
            const on = l.id === selected
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => { setPicked(l.id); setDrawn(true) }}
                className={cn(
                  'absolute min-h-11 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-4 text-[0.9375rem] font-medium transition-colors',
                  on ? 'bg-accent text-accent-ink' : 'bg-raised shadow-[0_0_0_1px_var(--line)] hover:shadow-[0_0_0_1px_var(--ink)]',
                )}
                style={{ left: small ? (l.id === '' ? '34%' : '62%') : at.x, top: at.y }}
              >
                {l.text}
              </button>
            )
          })}
        </>
      )}
    </div>
  )
}

/** The same drawing as a quiet background (sign-in pages, the closing band). `lit` = a route to highlight. */
export function StillFan({ lit, className }: { lit?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const { w, h } = useSize(box)
  return (
    <div ref={box} className={cn('absolute inset-0 overflow-hidden', className)} aria-hidden>
      {w > 0 && (
        <svg viewBox={`0 0 ${w} ${h}`} className="size-full">
          {threadPaths(w, h).map((p) => <path key={p.id} d={p.d} className={lit?.startsWith(p.id) ? 'thread-lit' : 'thread-line'} />)}
        </svg>
      )}
    </div>
  )
}
