import { useCallback, useState } from 'react'
import { CheckCircle2, Copy, FileText, RefreshCw, X } from 'lucide-react'
import { Button, Spinner } from '@/components/ui/primitives'
import { Dialog, toast } from '@/components/ui/overlays'
import { copyText } from '@/lib/clipboard'
import { cn } from '@/lib/utils'
import { firstLine } from './pastedText'
import type { Attachment } from './useAttachments'

const action = 'rounded-md px-1.5 py-0.5 font-medium text-ink-2 underline-offset-2 hover:underline'

/** The chip of a text file made from a long paste: preview, size, and ways to get the text back. */
export function PastedTextChip({ a, onRemove, onRetry, onPutBack }: { a: Attachment; onRemove: () => void; onRetry: () => void; onPutBack?: () => void }) {
  const [viewing, setViewing] = useState(false)
  // stable: the dialog moves focus whenever this changes
  const close = useCallback(() => setViewing(false), [])
  const text = a.pasted ?? ''
  const count = `${text.length.toLocaleString('en-US')} characters`
  const failed = a.phase === 'failed' || a.phase === 'upload_failed'
  const label = a.phase === 'ready' ? 'Ready' : failed ? (a.error ?? 'Failed') : 'Preparing your text…'

  const copy = async () => {
    if (await copyText(text)) toast('Copied', 'success')
    else toast('Could not copy. Select the text and copy it yourself.', 'error')
  }

  return (
    <li
      data-testid="pasted-chip"
      className={cn('flex max-w-full items-start gap-2 rounded-xl border px-2.5 py-1.5 text-xs', failed ? 'border-danger/40 bg-danger-soft' : 'border-line bg-surface')}
    >
      <FileText className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
      <div className="min-w-0">
        <div className="max-w-64 truncate font-medium text-ink">{a.file.name}</div>
        <div className="max-w-64 truncate text-ink-2" data-testid="pasted-preview">
          {firstLine(text)}
        </div>
        <div className={cn('flex max-w-64 items-center gap-1', failed ? 'text-danger' : a.phase === 'ready' ? 'text-ok' : 'text-ink-3')}>
          {a.phase === 'ready' ? <CheckCircle2 className="size-3 shrink-0" aria-hidden /> : !failed && <Spinner className="size-3 shrink-0" />}
          <span className="truncate" title={failed ? a.error : undefined}>
            {label}
          </span>
          <span className="shrink-0">· {count}</span>
        </div>
        <div className="-ml-1.5 flex flex-wrap">
          <button type="button" onClick={() => setViewing(true)} aria-label={`View ${a.file.name}`} className={action}>
            View
          </button>
          {onPutBack && (
            <button type="button" onClick={onPutBack} className={action}>
              Put back in message
            </button>
          )}
        </div>
      </div>
      {failed && (
        <button type="button" onClick={onRetry} aria-label={`Retry ${a.file.name}`} className="rounded-md p-1 text-danger hover:bg-danger/10">
          <RefreshCw className="size-3.5" />
        </button>
      )}
      <button type="button" onClick={onRemove} aria-label={`Remove ${a.file.name}`} className="rounded-md p-1 text-ink-3 hover:bg-surface-2 hover:text-ink">
        <X className="size-3.5" />
      </button>
      <Dialog
        open={viewing}
        onClose={close}
        title={a.file.name}
        description={count}
        className="sm:max-w-2xl"
        footer={
          <Button onClick={() => void copy()}>
            <Copy className="size-4" aria-hidden /> Copy
          </Button>
        }
      >
        {/* plain text only: React escapes it, so HTML in the paste is shown, never run */}
        <pre data-autofocus tabIndex={0} className="max-h-[55dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-3 text-xs text-ink">
          {text}
        </pre>
      </Dialog>
    </li>
  )
}
