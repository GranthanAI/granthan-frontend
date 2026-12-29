import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink } from 'lucide-react'
import { Logo } from '@/components/ui/primitives'
import { Alert, Button, Spinner, TextField, buttonClass } from '@/components/ui/primitives'
import { errorMessage } from '@/lib/errors'
import { formatIstDate, formatLimit, formatPaise } from '@/lib/format'
import { planCopy } from '@/content/plans'
import { usePageMeta } from '@/lib/page-meta'
import { gstinError, hiddenGstin } from '@/lib/gstin'
import { cn, uuid } from '@/lib/utils'
import { authService } from '@/services/auth.service'
import { billingService } from '@/services/billing.service'
import { qk } from '@/lib/query-keys'
import type { BillingInterval, ChangeQuote, PlanEntry, PlansResponse } from '@/types/billing'
import { useBillingMe, useBillingProfile, useGstRegistered, useGstStates, usePlans } from './hooks'
import { useCheckoutFlow } from './useCheckoutFlow'

export type CheckoutKind = 'subscribe' | 'change' | 'resume'
export type ChangeDirection = 'upgrade' | 'downgrade'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Upgrade = pay now for a new period; downgrade = starts at the end of the paid period. */
export function changeDirection(plans: PlansResponse | undefined, fromCode: string, fromInterval: BillingInterval | null, to: PlanEntry, toInterval: BillingInterval): ChangeDirection {
  const from = plans?.plans.find((p) => p.code === fromCode)
  if (from && from.rank !== to.rank) return to.rank > from.rank ? 'upgrade' : 'downgrade'
  return fromInterval === 'month' && toInterval === 'year' ? 'upgrade' : 'downgrade'
}

/**
 * The wording for a plan change or resume, from billing's own quote (POST .../preview). Nothing is computed here:
 * every amount and date shown is a field of the quote.
 */
export function quoteCopy(q: ChangeQuote): string {
  if (q.kind === 'resume')
    return `Authorise payment again to keep your plan. It starts on ${formatIstDate(q.effective_at)}, when your paid period ends.`
  if (q.amount_due_now_paise > 0) {
    const back = q.refund_paise > 0 ? `; ${formatPaise(q.refund_paise)} for unused days goes back to your original payment method` : ''
    return `You'll pay ${formatPaise(q.amount_due_now_paise)} now for a new period${back}.`
  }
  return `Starts on ${formatIstDate(q.effective_at)}; authorise the new mandate now.`
}

interface Props {
  kind: CheckoutKind
  /** The plan being bought / switched to. Not needed for resume (the current plan is resumed). */
  plan?: PlanEntry | null
  interval: BillingInterval
  onClose: () => void
}

/**
 * The checkout page's content. Collects the billing details (state; GSTIN from a registered seller's customers), then runs
 * the payment (Razorpay or the simulator) and shows the result. `onClose` leaves the page.
 */
export function Checkout({ kind, plan: planProp, interval, onClose }: Props) {
  const me = useBillingMe().data
  const plans = usePlans().data
  const user = useQuery({ queryKey: ['auth', 'me'], queryFn: () => authService.me(), staleTime: 0 })
  const plan = useMemo(() => planProp ?? plans?.plans.find((p) => p.code === me?.plan.code) ?? null, [planProp, plans, me])
  const planName = plan ? cap(plan.code) : 'your plan'
  const price = plan?.prices[interval]
  const qc = useQueryClient()
  const states = useGstStates()
  const gst = useGstRegistered()
  const profile = useBillingProfile()
  // billing's quote for a change / resume: shown as is, and the Pay button carries its amount
  const quoteKey = ['billing', 'quote', kind, plan?.code ?? '', interval] as const
  const quote = useQuery({
    queryKey: quoteKey,
    queryFn: () => (kind === 'resume' ? billingService.previewResume() : billingService.previewChange({ plan_code: plan!.code, interval })),
    enabled: kind !== 'subscribe' && !!plan,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

  const [stateCode, setStateCode] = useState('')
  const [legalName, setLegalName] = useState('')
  const [gstin, setGstin] = useState('')
  const [touched, setTouched] = useState(false)
  const email = profile.data?.billing_email || user.data?.email || ''
  // prefill from the saved billing details (once, and never over what the user already typed)
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || !profile.data) return
    prefilled.current = true
    const p = profile.data
    setStateCode((v) => v || p.state_code || '')
    setLegalName((v) => v || p.legal_name || '')
    setGstin((v) => v || p.gstin || '')
  }, [profile.data])

  const flow = useCheckoutFlow({ email })
  // One key per payment attempt: a retry of the same attempt replays the same checkout instead of creating another.
  const attemptKey = useRef<string | null>(null)
  const resend = useMutation({ mutationFn: () => authService.resendVerification(email) })

  const gErr = gst ? gstinError(gstin, stateCode) : null
  const needsDetails = kind === 'subscribe'
  const detailsOk = !needsDetails || (!!stateCode && !gErr)

  const start = () => {
    setTouched(true)
    if (!detailsOk || !plan) return
    attemptKey.current ??= uuid()
    const key = attemptKey.current
    if (kind === 'subscribe') {
      // keep what was entered for next time (future invoices only); a failure here never blocks the payment
      void billingService
        .saveProfile({ billing_email: email, state_code: stateCode, gstin: (gst ? gstin.trim().toUpperCase() : hiddenGstin(gstin, stateCode, legalName)) || null, legal_name: legalName.trim() || null })
        .then((p) => qc.setQueryData(qk.billingProfile, p))
        .catch(() => undefined)
      flow.begin(() =>
        billingService.checkout(
          { plan_code: plan.code, interval, state_code: stateCode, email, ...(legalName.trim() ? { legal_name: legalName.trim() } : {}), ...(gst && gstin.trim() ? { gstin: gstin.trim().toUpperCase() } : {}) },
          key,
        ),
      )
    } else if (kind === 'change') {
      flow.begin(() => billingService.changePlan({ plan_code: plan.code, interval }, key))
    } else {
      flow.begin(() => billingService.resume(key))
    }
  }

  const title = kind === 'resume' ? `Resume ${planName}` : kind === 'change' ? (quote.data && quote.data.amount_due_now_paise === 0 ? `Switch to ${planName}` : `Upgrade to ${planName}`) : `Subscribe to ${planName}`
  const busy = flow.phase === 'starting' || flow.phase === 'awaiting' || flow.phase === 'verifying'
  const verified = user.data?.is_email_verified === true
  const verifying = flow.phase === 'verifying'
  const waiting = flow.phase === 'awaiting' || verifying
  const amount = kind === 'subscribe' ? price : quote.data?.amount_due_now_paise
  usePageMeta(`${title} - GranthanAI`, 'Checkout for your GranthanAI plan.')
  const inRouter = useInRouterContext()
  const rows = plan
    ? ([
        ['Messages every day', plan.limits.messages_per_day],
        ['Advanced answers every day', plan.limits.best_per_day],
        ['Documents per tree', plan.limits.documents_per_tree],
        ['Storage (MB)', plan.limits.storage_mb],
      ] as const).filter(([, v]) => typeof v === 'number' && v !== 0)
    : []

  const back = kind === 'resume' ? 'Back to billing' : 'Back to plans'
  return (
    <div className="grid min-h-dvh bg-canvas text-ink min-[861px]:grid-cols-[5fr_6fr]">
      <aside aria-label="Order summary" className="bg-surface px-[max(20px,5vw)] py-10">
        <div className="mx-auto grid max-w-md gap-4 min-[861px]:mr-0">
          {inRouter ? <Link to="/" aria-label="GranthanAI home" className="justify-self-start rounded-lg"><Logo /></Link> : <a href="/" aria-label="GranthanAI home" className="justify-self-start rounded-lg"><Logo /></a>}
          {!verifying && flow.phase !== 'success' && (
            <button onClick={onClose} className="min-h-11 justify-self-start rounded-lg text-[0.9375rem] text-ink-2 underline underline-offset-[3px] hover:text-ink">{back}</button>
          )}
          <p className="mt-2 text-xl font-medium">{plan ? planCopy(plan.code).name : 'Your plan'}, {interval === 'year' ? 'yearly' : 'monthly'}</p>
          {price != null && (
            <p className="text-[clamp(2.75rem,6vw,4.5rem)] font-medium leading-none tracking-[-0.045em]">
              {formatPaise(price)}
              {gst && <span className="ml-2 align-middle text-sm font-normal tracking-normal text-ink-3"> incl. GST</span>}
            </p>
          )}
          <p className="text-ink-2">Renews every {interval === 'year' ? 'year' : 'month'} until you cancel.</p>
          {kind !== 'subscribe' && quote.isPending && <p role="status" className="flex items-center gap-2 text-sm text-ink-3"><Spinner className="size-3" /> Working out the amounts…</p>}
          {kind !== 'subscribe' && quote.data && <p className="text-[0.9375rem] text-ink-2" data-testid="change-copy">{quoteCopy(quote.data)}</p>}
          {kind !== 'subscribe' && quote.isError && <p role="alert" className="text-sm text-danger">{errorMessage(quote.error)}</p>}
          <dl className="text-[0.9375rem]">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-t border-line py-2.5">
                <dt className="text-ink-2">{label}</dt>
                <dd className="font-semibold">{formatLimit(value)}</dd>
              </div>
            ))}
            {kind !== 'resume' && amount != null && (
              <div className="flex justify-between gap-4 border-t border-ink py-3 font-semibold">
                <dt>Pay today</dt>
                <dd>{formatPaise(amount)}</dd>
              </div>
            )}
          </dl>
        </div>
      </aside>
      <main className="px-[max(20px,5vw)] py-10">
        <div className="mx-auto grid max-w-md gap-5 min-[861px]:ml-0 min-[861px]:pt-24">
          <div>
            <h1 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-medium leading-tight tracking-[-0.032em]">{title}</h1>
            <p className="mt-2 text-ink-2">You'll finish paying in Razorpay's secure window.</p>
          </div>
      {flow.phase === 'success' ? (
        <Success planName={planName} gst={gst} onClose={onClose} />
      ) : user.isPending ? (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-2"><Spinner /> Checking your account…</p>
      ) : user.isError ? (
        <Alert tone="error" action={<Button size="sm" onClick={() => void user.refetch()}>Try again</Button>}>Could not load your account. {errorMessage(user.error)}</Alert>
      ) : !verified ? (
        <div className="space-y-3" data-testid="verify-step">
          <Alert tone="warn">Verify your email before paying. We use it for your {gst ? 'invoice and payment receipts' : 'receipts'}.</Alert>
          <p className="text-sm text-ink-2">Your email is <strong>{email}</strong>. Open the verification email we sent, then check again here.</p>
          {resend.isSuccess && <p role="status" className="text-sm text-ok">Verification email sent.</p>}
          {resend.isError && <p role="alert" className="text-sm text-danger">{errorMessage(resend.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => resend.mutate()} loading={resend.isPending}>Resend email</Button>
            <Button variant="primary" onClick={() => void user.refetch()} loading={user.isFetching}>I've verified, check again</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {needsDetails && !waiting && (
            <form noValidate onSubmit={(e) => { e.preventDefault(); start() }} className="space-y-3" id="checkout-form">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">State (place of supply)</span>
                <select
                  value={stateCode}
                  onChange={(e) => { attemptKey.current = null; setStateCode(e.target.value) }}
                  aria-invalid={touched && !stateCode}
                  disabled={busy}
                  className={cn('h-12 w-full rounded-xl border bg-raised px-3 text-base', touched && !stateCode ? 'border-danger' : 'border-line')}
                >
                  <option value="">Select your state…</option>
                  {(states.data?.states ?? []).map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
                </select>
                {touched && !stateCode && <span role="alert" className="mt-1 block text-xs text-danger">{gst ? 'Choose your state: it decides which GST applies.' : 'Choose your state.'}</span>}
              </label>
              <TextField label="Business name (optional)" value={legalName} onChange={(e) => { attemptKey.current = null; setLegalName(e.target.value) }} maxLength={200} disabled={busy} autoComplete="organization" />
              {gst && (
                <TextField
                  label="GSTIN (optional)"
                  value={gstin}
                  onChange={(e) => { attemptKey.current = null; setGstin(e.target.value.toUpperCase()) }}
                  maxLength={15}
                  disabled={busy}
                  hint="Add it to get a GST invoice in your business name."
                  error={gstin && gErr ? gErr : undefined}
                />
              )}
            </form>
          )}

          {waiting && (
            <div className="grid justify-items-center gap-3 py-6 text-center">
              <Spinner className="size-8" />
              {verifying ? (
                <p role="status" className="text-ink-2">Confirming your payment…</p>
              ) : (
                <>
                  <h2 className="text-2xl font-medium tracking-tight">Finish in the payment window</h2>
                  {!flow.blockedUrl && <p role="status" className="text-ink-2">Complete the payment in the window we opened…</p>}
                </>
              )}
            </div>
          )}
          {flow.blockedUrl && (
            <Alert tone="warn" action={<Button size="sm" variant="primary" onClick={flow.openBlocked}><ExternalLink className="size-3.5" /> Open payment window</Button>}>
              Your browser blocked the payment pop-up.
            </Alert>
          )}
          {flow.phase === 'dismissed' && (
            <Alert tone="warn" action={<Button size="sm" onClick={flow.retry}>Try again</Button>}>Payment not completed. You haven't been charged for this attempt.</Alert>
          )}
          {flow.phase === 'error' && flow.error && (
            <Alert tone="error" action={<Button size="sm" onClick={flow.retry}>Try again</Button>}>{flow.error}</Alert>
          )}

          <p className="text-xs text-ink-3" data-testid="checkout-legal">
            By paying you agree to our <a href="/terms" target="_blank" rel="noreferrer" className="underline">Terms</a>, <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy Policy</a> and <a href="/refund-policy" target="_blank" rel="noreferrer" className="underline">Refund Policy</a>. Digital service: <a href="/shipping-policy" target="_blank" rel="noreferrer" className="underline">Shipping</a> · <a href="/contact" target="_blank" rel="noreferrer" className="underline">Contact</a> · <a href="/about" target="_blank" rel="noreferrer" className="underline">About</a>.
          </p>
          {flow.phase === 'awaiting' ? (
            <Button variant="secondary" size="lg" className="w-full" onClick={flow.reset}>Go back</Button>
          ) : !verifying ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="ghost" size="lg" onClick={onClose}>Cancel</Button>
              <Button variant="primary" size="lg" className="flex-1" onClick={start} loading={flow.phase === 'starting'} disabled={busy || !plan || (kind !== 'subscribe' && !quote.data)}>
                {actionLabel(kind, quote.data, price)}
              </Button>
            </div>
          ) : null}
        </div>
      )}
        </div>
      </main>
    </div>
  )
}

function actionLabel(kind: CheckoutKind, q: ChangeQuote | undefined, price: number | undefined): string {
  if (kind === 'resume') return 'Resume'
  if (kind === 'change') return q && q.amount_due_now_paise > 0 ? `Pay ${formatPaise(q.amount_due_now_paise)}` : 'Schedule and authorise'
  return price != null ? `Pay ${formatPaise(price)}` : 'Continue'
}

function Success({ planName, gst, onClose }: { planName: string; gst: boolean; onClose: () => void }) {
  const inRouter = useInRouterContext()
  const cls = buttonClass()
  return (
    <div className="space-y-4 text-center" data-testid="checkout-success">
      <CheckCircle2 className="mx-auto size-10 text-ok" aria-hidden />
      <div>
        <h3 className="text-lg font-semibold">You're on {planName}</h3>
        <p className="mt-1 text-sm text-ink-2">Your payment went through. New models are unlocked now, and your {gst ? 'invoice' : 'receipt'} is under Settings → Billing.</p>
      </div>
      <div className="flex justify-center gap-2">
        <Button onClick={onClose}>Close</Button>
        {inRouter ? <Link to="/" className={cls}>Start chatting</Link> : <a href="/" className={cls}>Start chatting</a>}
      </div>
    </div>
  )
}
