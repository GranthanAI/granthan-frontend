import { Logo } from './primitives'

export function FullScreenLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex h-dvh items-center justify-center bg-canvas text-ink-2">
      <div className="flex flex-col items-center gap-3">
        <Logo />
        <span className="text-sm">{label}</span>
      </div>
    </div>
  )
}
