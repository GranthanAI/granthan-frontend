import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { Alert, Button, Skeleton, TextField, buttonClass } from '@/components/ui/primitives'
import { ConfirmDialog, toast } from '@/components/ui/overlays'
import { SettingsSection } from '@/components/settings/controls'
import { CreditsSettings } from '@/components/settings/CreditsSettings'
import { WhatsIncluded } from '@/components/billing/WhatsIncluded'
import { invalidateBilling, useBillingMe, useBillingProfile, useGstRegistered, useGstStates, useInvoices, usePlans } from '@/features/billing/hooks'
import { saveBlob, safeFileName } from '@/lib/download'
import { toApiError, errorMessage } from '@/lib/errors'
import { fieldErrors, gstinError, hiddenGstin } from '@/lib/gstin'
import { qk } from '@/lib/query-keys'
import { formatIstDate, formatLimit, formatPaise } from '@/lib/format'
import { youtubeEnabled } from '@/lib/config'
import { billingService } from '@/services/billing.service'
import { isCreditNote, type BillingMe, type Invoice } from '@/types/billing'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const STATUS_LABEL: Record<string, string> = {
  free: 'Free',
  active: 'Active',
  past_due: 'Payment failed',
  suspended: 'Suspended',
  cancelling: 'Ending',
}

/** Settings → Billing: the plan, its status and dates, cancel / resume, and the invoices and credit notes. */
export function BillingSettings() {
  const meQuery = useBillingMe()
  const me = meQuery.data
  const plans = usePlans().data
  const gst = useGstRegistered()
  const navigate = useNavigate()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const qc = useQueryClient()

  const cancel = useMutation({
    mutationFn: () => billingService.cancel(),
    onSuccess: () => {
      invalidateBilling(qc, { all: true })
      setConfirmCancel(false)
      toast('Your subscription will end at the end of the paid period', 'success')
    },
  })

  if (meQuery.isPending) return <SettingsSection title="Billing"><Skeleton className="h-24 w-full" /></SettingsSection>
  if (meQuery.isError || !me)
    return (
      <SettingsSection title="Billing">
        <Alert tone="error" action={<Button size="sm" onClick={() => void meQuery.refetch()}>Retry</Button>}>
          Could not load your billing details. {errorMessage(meQuery.error)}
        </Alert>
      </SettingsSection>
    )

  const paid = me.plan.code !== 'free' && me.status !== 'free'
  const ending = me.status === 'cancelling' || me.cancel_at_period_end
  const planEntry = plans?.plans.find((p) => p.code === me.plan.code)
  const price = planEntry?.prices[me.plan.interval ?? 'month']
  const until = formatIstDate(me.current_period_end)

  return (
    <>
      <SettingsSection title="Billing" description={`Your plan, how it renews, and your ${gst ? 'invoices' : 'receipts'}.${gst ? ' Prices include GST.' : ''}`}>
        <div className="space-y-5 rounded-[28px] bg-surface p-6 sm:p-8">
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-2 text-sm" data-testid="plan-summary">
          <dt className="text-ink-3">Plan</dt>
          <dd>
            <span className="text-4xl font-medium tracking-[-0.032em]">{cap(me.plan.code)}</span>
            {paid && me.plan.interval && <span className="font-normal text-ink-2"> · {me.plan.interval === 'year' ? 'yearly' : 'monthly'}{price != null && ` · ${formatPaise(price)}`}</span>}
          </dd>
          <dt className="text-ink-3">Status</dt>
          <dd data-testid="plan-status">{STATUS_LABEL[me.status] ?? cap(me.status)}</dd>
          {paid && until && (
            <>
              <dt className="text-ink-3">{ending ? 'Access until' : 'Renews on'}</dt>
              <dd>{until}</dd>
            </>
          )}
          {me.status === 'past_due' && me.grace_until && (
            <>
              <dt className="text-ink-3">Pay by</dt>
              <dd>{formatIstDate(me.grace_until)}</dd>
            </>
          )}
          {me.pending_change && (
            <>
              <dt className="text-ink-3">Scheduled</dt>
              <dd>Switches to {cap(me.pending_change.plan_code)}{me.pending_change.interval ? ` (${me.pending_change.interval === 'year' ? 'yearly' : 'monthly'})` : ''} on {until}</dd>
            </>
          )}
          <dt className="text-ink-3">Payments</dt>
          <dd>{me.payment_mode === 'simulated' ? 'Simulated (no real money)' : 'Live'}</dd>
        </dl>

        {me.status === 'past_due' && me.payment_action_url && (
          <Alert tone="error" action={<a href={me.payment_action_url} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', 'sm')}>Pay now</a>}>
            Your last payment failed. Pay now to keep {cap(me.plan.code)}.
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <Link to="/pricing" className={buttonClass()}>
            {paid ? 'Change plan' : 'Upgrade'}
          </Link>
          {paid && ending && <Button onClick={() => navigate(`/checkout?kind=resume&interval=${me.plan.interval ?? 'month'}`)}>Resume</Button>}
          {paid && !ending && <Button variant="danger" onClick={() => { cancel.reset(); setConfirmCancel(true) }}>Cancel subscription</Button>}
        </div>
        {ending && paid && <p className="text-sm text-ink-2">Your plan ends on {until}. Resume to keep it.</p>}
        {me.status === 'suspended' && (
          <Alert tone="error">Your plan is suspended because the payment could not be collected.</Alert>
        )}
        {me.pending_change && (
          <p className="text-sm text-ink-2">
            Your plan changes to {cap(me.pending_change.plan_code)}{until ? ` on ${until}` : ''}. Until then nothing changes.
          </p>
        )}
        </div>
        <Usage me={me} />
      </SettingsSection>

      <BillingDetails />

      <CreditsSettings />

      <SettingsSection title="What's included" description="Your plan's models and daily allowances.">
        <WhatsIncluded />
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm" aria-label="What your plan includes">
          <Limit label="Messages every day" value={me.limits.messages_per_day} />
          <Limit label="Advanced answers every day" value={me.limits.best_per_day} />
          <Limit label="Saved memory facts" value={me.limits.memory_facts} />
          <Limit label="Storage (MB)" value={me.limits.storage_mb} />
        </ul>
      </SettingsSection>

      <Invoices />

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => cancel.mutate()}
        title="Cancel your subscription?"
        description={cancelText(me, until)}
        confirmLabel="Cancel subscription"
        loading={cancel.isPending}
        error={cancel.isError ? errorMessage(cancel.error) : null}
      />
    </>
  )
}

/** Meters for what billing reports as used, against the plan's limit. No number from billing, no meter. */
function Usage({ me }: { me: BillingMe }) {
  const meters = [
    ['Messages today', me.usage_today?.total, me.limits.messages_per_day],
    ['Advanced answers today', me.usage_today?.best, me.limits.best_per_day],
    ...(youtubeEnabled() ? [['YouTube videos this month', me.usage_month?.youtube_videos, me.limits.youtube_per_month] as const] : []),
  ].filter((m): m is [string, number, number] => typeof m[1] === 'number' && typeof m[2] === 'number' && m[2] > 0)
  if (!meters.length) return null
  return (
    <div>
      <h3 className="text-lg font-medium">Usage</h3>
      <ul className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {meters.map(([label, used, limit]) => (
          <li key={label}>
            <p className="flex justify-between gap-3 text-sm"><span className="text-ink-2">{label}</span><span className="font-semibold">{formatLimit(used)} of {formatLimit(limit)}</span></p>
            <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
              <div className={used >= limit * 0.8 ? 'h-full bg-warn' : 'h-full bg-ink'} style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-3">Daily numbers reset at midnight, Indian time.</p>
    </div>
  )
}

export const cancelText = (me: BillingMe, until: string) =>
  `You keep ${cap(me.plan.code)} until ${until || 'the end of the paid period'}. After that you move to Free and won't be charged again. You can resume any time before then.`

function Limit({ label, value }: { label: string; value: number }) {
  return (
    <li className="flex justify-between gap-3 border-b border-line/60 py-1">
      <span className="text-ink-2">{label}</span>
      <span className="font-medium">{value === 0 ? '—' : formatLimit(value)}</span>
    </li>
  )
}

/** Tax invoices and credit notes are different documents: listed separately. */
function Invoices() {
  const gst = useGstRegistered()
  const q = useInvoices()
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState('')

  const download = async (i: Invoice) => {
    setError('')
    setDownloading(i.id)
    try {
      // Fetched with the Authorization header (the browser cannot add it to a plain link), then saved.
      saveBlob(await billingService.invoicePdf(i.id), safeFileName(i.number, 'invoice', '.pdf'))
    } catch (e) {
      setError(`Could not download ${i.number}. ${errorMessage(e)}`)
    } finally {
      setDownloading(null)
    }
  }

  const all = q.data?.invoices ?? []
  const invoices = all.filter((i) => !isCreditNote(i))
  const notes = all.filter(isCreditNote)

  return (
    <>
      <SettingsSection title={gst ? 'Invoices' : 'Receipts'}>
        {q.isPending && <Skeleton className="h-12 w-full" />}
        {q.isError && <Alert tone="error" action={<Button size="sm" onClick={() => void q.refetch()}>Retry</Button>}>Could not load {gst ? 'invoices' : 'receipts'}. {errorMessage(q.error)}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {q.isSuccess && <Table rows={invoices} empty={gst ? 'No invoices yet.' : 'No receipts yet.'} onDownload={download} busy={downloading} />}
      </SettingsSection>
      <SettingsSection title="Credit notes" description="Issued when part of a payment is refunded.">
        {q.isSuccess && <Table rows={notes} empty="No credit notes." onDownload={download} busy={downloading} credit />}
      </SettingsSection>
    </>
  )
}

function Table({ rows, empty, onDownload, busy, credit }: { rows: Invoice[]; empty: string; onDownload: (i: Invoice) => void; busy: string | null; credit?: boolean }) {
  if (!rows.length) return <p className="text-sm text-ink-3">{empty}</p>
  return (
    <ul className="divide-y divide-line border-y border-line">
      {rows.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div className="min-w-0">
            <p className="font-medium">{i.number}</p>
            <p className="text-xs text-ink-3">
              {formatIstDate(i.issued_at)}
              {credit && i.original_number && <> · against {i.original_number}</>}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="font-medium">{credit ? `-${formatPaise(i.total_paise)}` : formatPaise(i.total_paise)}</span>
            <Button size="sm" variant="ghost" className="text-accent" onClick={() => onDownload(i)} disabled={!i.pdf_ready} loading={busy === i.id} aria-label={`Download PDF ${i.number}`} title={i.pdf_ready ? 'Download PDF' : 'The PDF is still being prepared'}>
              <Download className="size-3.5" aria-hidden /> Download
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Billing email, state and (registered seller only) optional GSTIN: saved to billing, applied to FUTURE invoices only. */
function BillingDetails() {
  const profile = useBillingProfile()
  const states = useGstStates()
  const gst = useGstRegistered()
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [stateCode, setStateCode] = useState('')
  const [gstin, setGstin] = useState('')
  const [legalName, setLegalName] = useState('')
  const [server, setServer] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState<unknown>(null)
  if (profile.data && loaded !== profile.data) {
    setLoaded(profile.data)
    setEmail(profile.data.billing_email ?? '')
    setStateCode(profile.data.state_code ?? '')
    setGstin(profile.data.gstin ?? '')
    setLegalName(profile.data.legal_name ?? '')
  }
  const save = useMutation({
    mutationFn: () => billingService.saveProfile({ billing_email: email.trim(), state_code: stateCode, gstin: (gst ? gstin.trim().toUpperCase() : hiddenGstin(gstin, stateCode, legalName)) || null, legal_name: legalName.trim() || null }),
    onSuccess: (p) => {
      qc.setQueryData(qk.billingProfile, p)
      setServer({})
      toast(`Billing details saved. They apply to future ${gst ? 'invoices' : 'receipts'}.`, 'success')
    },
    onError: (e) => setServer(fieldErrors(toApiError(e).problemErrors)),
  })
  const gErr = gst && gstin ? gstinError(gstin, stateCode) : null
  const nameErr = gst && gstin && !legalName.trim() ? 'Required when a GSTIN is given.' : null
  const emailErr = email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ? 'Enter a valid email address.' : null
  const valid = !!email.trim() && !emailErr && !!stateCode && !gErr && !nameErr

  return (
    <SettingsSection title="Billing details" description={gst ? 'Used on your invoices. A change applies to future invoices only; invoices already issued keep the details they were issued with.' : 'Used on your receipts. A change applies to future receipts only; receipts already issued keep the details they were issued with.'}>
      {profile.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <form noValidate className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate() }}>
          {save.isError && !Object.keys(server).length && <Alert tone="error">{errorMessage(save.error)}</Alert>}
          <TextField label="Billing email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={emailErr ?? server.billing_email} autoComplete="email" />
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">State (place of supply)</span>
            <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="h-10 w-full rounded-lg border border-line bg-raised px-3 text-sm">
              <option value="">Select your state…</option>
              {(states.data?.states ?? []).map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
            </select>
            {server.state_code && <span role="alert" className="mt-1 block text-xs text-danger">{server.state_code}</span>}
          </label>
          {gst && <TextField label="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} maxLength={15} error={(gErr ?? server.gstin) || undefined} />}
          <TextField label="Legal name" value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={200} error={nameErr ?? server.legal_name} hint={gst ? 'The name on a GST invoice.' : 'The name on your receipts.'} />
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!valid}>Save billing details</Button>
        </form>
      )}
    </SettingsSection>
  )
}
