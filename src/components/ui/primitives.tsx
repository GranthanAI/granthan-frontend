import { forwardRef, useId, useState } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden className={cn('size-4 animate-spin', className)} />
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg' | 'icon'

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-canvas hover:bg-ink/85',
  secondary: 'bg-surface-2 text-ink hover:bg-line',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'border border-line text-danger hover:bg-danger-soft',
}
// touch targets are at least 44px on touch screens; a mouse gets the compact sizes
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm gap-1.5 pointer-coarse:h-11',
  md: 'h-11 px-5 text-[0.9375rem] gap-2',
  lg: 'h-12 px-6 text-base gap-2',
  icon: 'size-9 justify-center pointer-coarse:size-11',
}

/** The same look for links that act as buttons. */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', className?: string) =>
  cn('inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors', variants[variant], sizes[size], className)

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, disabled, className, children, type, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, cn('disabled:cursor-not-allowed disabled:opacity-50', className))}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
})

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export const TextField = forwardRef<HTMLInputElement, FieldProps>(function TextField(
  { label, error, hint, className, type = 'text', id, ...rest },
  ref,
) {
  const auto = useId()
  const fid = id ?? auto
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  const describedBy = error ? `${fid}-err` : hint ? `${fid}-hint` : undefined
  return (
    <div className={className}>
      <label htmlFor={fid} className="mb-1.5 block text-[0.9375rem] font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={fid}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-12 w-full rounded-xl border bg-raised px-3.5 text-base text-ink placeholder:text-ink-3',
            'transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25',
            error ? 'border-danger' : 'border-line',
            isPassword && 'pr-12',
          )}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-ink-3 hover:text-ink"
          >
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${fid}-err`} role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="mt-1.5 text-xs text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  )
})

const tones = {
  error: { cls: 'bg-danger-soft text-danger', Icon: AlertCircle },
  success: { cls: 'bg-ok-soft text-ok', Icon: CheckCircle2 },
  info: { cls: 'bg-accent-soft text-accent', Icon: Info },
  warn: { cls: 'bg-warn-soft text-warn', Icon: AlertCircle },
}

export function Alert({
  tone = 'info',
  children,
  action,
  className,
}: {
  tone?: keyof typeof tones
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  const { cls, Icon } = tones[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm', cls, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton h-4', className)} />
}

/** The brand mark (a G whose crossbar is two branches merging) and, unless `withName` is false, the wordmark. */
export function Logo({ className, withName = true }: { className?: string; withName?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-[9px] tracking-[-0.025em]', className)}>
      <svg viewBox="271 205 210 210" className="size-[26px] shrink-0" fill="none" aria-hidden>
        <path d="M438 241A92.5 92.5 0 1 0 468.5 310" className="stroke-(--brand)" strokeWidth="25" strokeLinecap="round" />
        <path
          d="M361 275H375C403 275 408 310 441 310H468M361 345H375C403 345 408 310 441 310"
          className="stroke-(--brand)"
          strokeWidth="19"
          strokeLinejoin="round"
        />
        <circle cx="361" cy="275" r="19" className="fill-(--brand-dot)" />
        <circle cx="361" cy="345" r="19" className="fill-(--brand-dot)" />
      </svg>
      {withName && (
        <span className="whitespace-nowrap text-[1.1875rem] leading-none">
          <span className="font-bold">Granthan</span> AI
        </span>
      )}
    </span>
  )
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {icon && <div className="text-ink-3">{icon}</div>}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {children && <p className="max-w-xs text-sm text-ink-2">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
