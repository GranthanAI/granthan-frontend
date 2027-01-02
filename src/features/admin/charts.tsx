import { useId, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/** Small SVG charts for the admin console: one axis, thin marks, a tooltip on hover and arrow keys, and every number in a table. */

export interface Series { name: string; values: number[]; color?: string }
interface TimeChartProps {
  title: string
  note?: string
  labels: string[]
  series: Series[]
  kind?: 'line' | 'column'
  format?: (n: number) => string
  axisFormat?: (n: number) => string
  /** The last column is an estimate: drawn as an outline. */
  estimate?: boolean
  /** Shown beside the title, e.g. a switch. */
  action?: React.ReactNode
}

const COLORS = ['var(--chart-1)', 'var(--chart-2)']
const HEIGHT = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 52 }
const plain = (n: number) => String(n)

/** A round axis maximum and its steps: 0, 5, 10 rather than 0, 3.7, 7.4. Counts never get fractional steps. */
export function ticks(max: number): number[] {
  if (max <= 0) return [0, 1]
  const raw = max / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power)
  const out = [0]
  while (out[out.length - 1]! < max) out.push(out.length * step)
  return out
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => el.clientWidth && setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

export function Card({ title, note, action, children, className }: { title: string; action?: React.ReactNode; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('min-w-0 rounded-card border border-line bg-raised p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id={id} className="text-sm font-semibold">{title}</h2>{action}</div>
      {note && <p className="mt-0.5 text-xs text-ink-3">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** A column with a 4px rounded top and a square base. */
const column = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

export function TimeChart({ title, note, labels, series, kind = 'line', format = plain, axisFormat = format, estimate, action }: TimeChartProps) {
  const [ref, width] = useWidth()
  const [at, setAt] = useState<number | null>(null)
  const n = labels.length
  const innerW = Math.max(1, width - PAD.left - PAD.right)
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const steps = ticks(Math.max(0, ...series.flatMap((s) => s.values)))
  const top = steps[steps.length - 1]!
  const band = innerW / Math.max(1, n)
  const x = (i: number) => PAD.left + band * (i + 0.5)
  const y = (v: number) => PAD.top + innerH * (1 - Math.max(0, v) / top)
  const color = (i: number) => series[i]?.color ?? COLORS[i % COLORS.length]!
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 64))))
  const barW = Math.min(24, Math.max(1, band - 2))
  const empty = series.every((s) => s.values.every((v) => v === 0))
  const pick = (clientX: number, el: Element) => {
    const i = Math.floor((clientX - el.getBoundingClientRect().left - PAD.left) / band)
    setAt(Math.min(n - 1, Math.max(0, i)))
  }
  const key = (e: React.KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (e.key === 'Escape') setAt(null)
    if (!move) return
    e.preventDefault()
    setAt((i) => Math.min(n - 1, Math.max(0, (i ?? (move > 0 ? -1 : n)) + move)))
  }
  const say = (i: number) => `${labels[i]}: ${series.map((s) => `${s.name} ${format(s.values[i] ?? 0)}`).join(', ')}`

  return (
    <Card title={title} note={note} action={action}>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Legend">
          {series.map((s, i) => <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded" style={{ background: color(i) }} />{s.name}</li>)}
        </ul>
      )}
      <div ref={ref} className="relative">
        <svg width="100%" height={HEIGHT} role="img" aria-label={`${title}. Use the arrow keys to read the values.`} tabIndex={0} className="block touch-pan-y"
          onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
          {steps.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--ink-3)" className="tabular-nums">{axisFormat(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => ((n - 1 - i) % every === 0 ? <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{l}</text> : null))}
          {kind === 'line' && at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--ink-3)" />}
          {kind === 'line' && series.map((s, si) => (
            <g key={s.name}>
              <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color(si)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {[at ?? n - 1].map((i) => s.values[i] !== undefined && <circle key={i} cx={x(i)} cy={y(s.values[i]!)} r={4} fill={color(si)} stroke="var(--raised)" strokeWidth={2} />)}
            </g>
          ))}
          {kind === 'column' && series[0]?.values.map((v, i) => {
            if (v <= 0) return null
            const guess = estimate && i === n - 1
            return <path key={i} d={column(x(i) - barW / 2, y(v), barW, PAD.top + innerH - y(v))} fill={color(0)} fillOpacity={guess ? 0.2 : at === null || at === i ? 1 : 0.5}
              stroke={guess ? color(0) : 'none'} strokeWidth={1.5} strokeDasharray={guess ? '4 3' : undefined} />
          })}
        </svg>
        {empty && <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-sm text-ink-3">Nothing in this period.</p>}
        {at !== null && labels[at] !== undefined && (
          <div data-testid="chart-tip" className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-pop"
            style={x(at) > width / 2 ? { right: width - x(at) + 10 } : { left: x(at) + 10 }}>
            <p className="text-ink-3">{labels[at]}{estimate && at === n - 1 ? ' (estimate)' : ''}</p>
            {series.map((s, i) => (
              <p key={s.name} className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full" style={{ background: color(i) }} /><strong className="font-semibold">{format(s.values[at] ?? 0)}</strong> <span className="text-ink-2">{s.name}</span></p>
            ))}
          </div>
        )}
        <p className="sr-only" aria-live="polite">{at !== null && labels[at] !== undefined ? say(at) : ''}</p>
      </div>
      <details className="mt-1 text-xs text-ink-2">
        <summary className="w-fit cursor-pointer text-ink-3 hover:underline">Show as a table</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left tabular-nums" aria-label={title}>
            <thead><tr className="text-ink-3"><th className="py-1 font-medium">{' '}<span className="sr-only">Date</span></th>{series.map((s) => <th key={s.name} className="font-medium">{s.name}</th>)}</tr></thead>
            <tbody>{labels.map((l, i) => <tr key={i} className="border-t border-line"><th scope="row" className="py-1 font-normal">{l}{estimate && i === n - 1 ? ' (estimate)' : ''}</th>{series.map((s) => <td key={s.name}>{format(s.values[i] ?? 0)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </Card>
  )
}

export interface Bar { label: string; value: number; display: string; detail?: string; muted?: boolean }

/** Horizontal bars with the name on the left and one number on the right; `max` fixes the full width (1 for percentages). */
export function BarList({ label, bars, max }: { label: string; bars: Bar[]; max?: number }) {
  const full = max ?? Math.max(1, ...bars.map((b) => b.value))
  return (
    <ul aria-label={label} className="space-y-2">
      {bars.map((b) => (
        <li key={b.label} title={b.detail} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate" title={b.label}>{b.label}</span>
          <span aria-hidden className="h-3.5"><span className="block h-full rounded-r" style={{ width: `${Math.min(100, (b.value / full) * 100)}%`, minWidth: b.value > 0 ? 2 : 0, background: b.muted ? 'var(--thread)' : 'var(--chart-1)' }} /></span>
          <span className="text-right tabular-nums">{b.display}{b.detail && <span className="sr-only">, {b.detail}</span>}</span>
        </li>
      ))}
    </ul>
  )
}
