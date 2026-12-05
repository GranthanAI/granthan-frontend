import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/primitives'
import { errorMessage } from '@/lib/errors'
import type { ConnectorAction } from '@/types/connectors'
import { AppGlyph } from './AppGlyph'
import { isNotFound, useApprove, useConnectorAction, useDeny } from './hooks'

const isHttps = (u: string | null | undefined): u is string => !!u && /^https:\/\//i.test(u)

function timeLeft(expiresAt: string, now: number): string {
  const ms = Date.parse(expiresAt) - now
  if (!Number.isFinite(ms) || ms <= 0) return 'Expiring'
  const mins = Math.ceil(ms / 60_000)
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min left` : `${mins} min left`
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [active])
  return now
}

function failedText(a: ConnectorAction): React.ReactNode {
  switch (a.error_code) {
    case 'OUTCOME_UNKNOWN': return `This may or may not have been created. Check ${a.app_name}.`
    case 'NOT_RUN': return "This didn't run. Ask again to retry."
    case 'WRITE_LIMIT_REACHED': return "You've reached today's limit for actions in connected apps."
    case 'NEEDS_REAUTH':
      return <>Access to {a.app_name} needs to be renewed. <Link className="underline" to="/settings/connectors">Open Connectors</Link></>
    default: return "This didn't complete."
  }
}

/**
 * Approval card for a connector write. Everything shown comes from GET /connectors/actions/{id}, never from the message
 * that carried the fence, so a made-up id can show nothing but "isn't available".
 */
export function ActionCard({ actionId }: { actionId: string }) {
  const q = useConnectorAction(actionId)
  const approve = useApprove(actionId)
  const deny = useDeny(actionId)
  const a = q.data
  const now = useNow(a?.status === 'pending')
  const busy = approve.isPending || deny.isPending

  if (q.isPending) return <div role="region" aria-label="Connector action" aria-busy className="not-prose my-3 rounded-xl border border-line px-3.5 py-3 text-sm text-ink-3">Loading…</div>

  if (!a) {
    return (
      <section aria-label="Connector action" className="not-prose my-3 rounded-xl border border-line px-3.5 py-3 text-sm text-ink-3">
        <p role="status">{isNotFound(q.error) ? "This action isn't available." : `Could not load this action. ${errorMessage(q.error)}`}</p>
        {!isNotFound(q.error) && <Button size="sm" className="mt-2" onClick={() => void q.refetch()}>Retry</Button>}
      </section>
    )
  }

  const decisionError = approve.error ?? deny.error
  const tone = a.status === 'failed' ? 'text-warn' : a.status === 'done' ? 'font-medium text-ink' : a.status === 'approved' ? 'text-ink-2' : 'text-ink-3'
  let status: React.ReactNode = null
  if (a.status === 'approved') status = 'Running…'
  else if (a.status === 'done') status = 'Done'
  else if (a.status === 'denied') status = 'You denied this.'
  else if (a.status === 'expired') status = 'This request expired.'
  else if (a.status === 'failed') status = failedText(a)

  return (
    <section aria-label={`${a.app_name} action`} className="not-prose my-3 rounded-xl border border-line bg-raised px-3.5 py-3 text-sm" data-testid="action-card">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2"><AppGlyph icon={a.icon} className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-3">{a.app_name}</p>
          <p className="break-words text-ink">{a.summary}</p>

          {a.status === 'pending' && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" disabled={busy} loading={approve.isPending} onClick={() => approve.mutate()}>Allow</Button>
              <Button size="sm" disabled={busy} loading={deny.isPending} onClick={() => deny.mutate()}>Deny</Button>
              <span className="text-xs text-ink-3">{timeLeft(a.expires_at, now)}</span>
            </div>
          )}
          {a.status === 'pending' && decisionError && <p role="alert" className="mt-2 text-xs text-danger">{errorMessage(decisionError)}</p>}

          {/* Always mounted so screen readers announce each change politely. */}
          <p role="status" aria-live="polite" className={status ? `mt-2 ${tone}` : undefined}>{status}</p>

          {a.status === 'done' && (
            <div className="mt-1 space-y-1">
              {isHttps(a.result_url) && (
                <a className="underline" href={a.result_url} target="_blank" rel="noopener noreferrer">Open in {a.app_name}</a>
              )}
              {a.result_excerpt && <p className="whitespace-pre-wrap text-ink-2">{a.result_excerpt}</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
