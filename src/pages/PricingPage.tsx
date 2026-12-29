import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Minus } from 'lucide-react'
import { SiteFooter, SiteHeader, WRAP } from '@/components/site/SiteChrome'
import { Alert, Button, Skeleton, buttonClass } from '@/components/ui/primitives'
import { usePageMeta } from '@/lib/page-meta'
import { CheckoutDialog, changeDirection, type CheckoutKind } from '@/features/billing/CheckoutDialog'
import { useBillingMe, useGstRegistered, useModelCatalog, usePlans, useWallet } from '@/features/billing/hooks'
import { includedByGroup, includedLine, joinNames, planIncludes, subscribablePlans } from '@/features/billing/includedModels'
import { TopupDialog } from '@/features/billing/TopupDialog'
import { errorMessage } from '@/lib/errors'
import { formatPaise } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useRestoreSession } from '@/app/router'
import type { BillingInterval, CatalogModel, PlanEntry } from '@/types/billing'
import { buildRows } from '@/features/billing/planTable'
import { GROUP_DESCRIPTIONS, GROUP_ORDER, PAYG_COPY, POPULAR_PLAN, PRICING_COPY, ROW_LABELS, WORDS, groupLabel, planCopy } from '@/content/plans'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The rows each card shows as its highlights (the full list is in the comparison table). */
const HIGHLIGHTS: Array<[string, string]> = [
  ['messagesPerDay', ROW_LABELS.messagesPerDay],
  ['bestPerDay', ROW_LABELS.bestPerDay],
  ['documents', ROW_LABELS.documents],
  ['customModes', ROW_LABELS.customModes],
  ['memoryFacts', ROW_LABELS.memoryFacts],
  ['storage', ROW_LABELS.storage],
  ['support', ROW_LABELS.support],
]

/** Public: reachable signed in and signed out. Prices are INR from /billing/plans (GST-inclusive when the seller is registered). */
export function PricingPage() {
  usePageMeta('Plans and pricing - GranthanAI', 'Plans for GranthanAI, an AI chat that branches. Start free and pay when you need more.')
  const status = useRestoreSession()
  const navigate = useNavigate()
  const plans = usePlans()
  const signedIn = status === 'authenticated'
  const gst = useGstRegistered()
  const me = useBillingMe().data
  const [interval, setInterval] = useState<BillingInterval>('month')
  const [checkout, setCheckout] = useState<{ kind: CheckoutKind; plan: PlanEntry } | null>(null)

  // Free, Pro, Max by rank; Pay as you Go (rank 0: credits never outrank a plan) always last
  const order = (p: PlanEntry) => (p.code === 'payg' ? 1000 : p.rank)
  const wallet = useWallet()
  // Pay as you Go shows only when the plans list it AND (signed in) the wallet routes answer; a 404 means it is off
  const list = [...(plans.data?.plans ?? [])].filter((p) => p.code !== 'payg' || !signedIn || wallet.enabled).sort((a, b) => order(a) - order(b))
  const [topup, setTopup] = useState(false)
  const current = signedIn ? me?.plan.code : undefined
  const currentInterval = me?.plan.interval ?? null
  const catalog = useModelCatalog().data?.models
  const models = Array.isArray(catalog) ? catalog : undefined
  const cells = Object.fromEntries(buildRows(list, models).map((r) => [r.key, r.cells]))
  // "Save up to N%" for paying yearly, shown beside the toggle (display only; the prices themselves are the API's)
  const yearlySaving = Math.max(0, ...list.map((p) => (p.prices.month && p.prices.year ? Math.round((1 - p.prices.year / (12 * p.prices.month)) * 100) : 0)))

  const choose = (plan: PlanEntry) => {
    if (!signedIn) return navigate('/signup', { state: { from: '/pricing' } })
    const paid = !!me && me.plan.code !== 'free' && me.status !== 'free'
    setCheckout({ kind: paid ? 'change' : 'subscribe', plan })
  }

  const h2 = 'text-[clamp(2rem,4.2vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance'
  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas text-[1.0625rem] text-ink">
      <SiteHeader from="/pricing" restoring={status === 'loading'} />

      <main className="pb-24">
        <section className={cn(WRAP, 'grid justify-items-center gap-5 pt-[clamp(48px,7vw,96px)] text-center')}>
          <h1 className="max-w-[18ch] text-[clamp(2.75rem,6.6vw,5.5rem)] font-medium leading-none tracking-[-0.04em] text-balance">{PRICING_COPY.title}</h1>
          <p className="max-w-[34em] text-[clamp(1.0625rem,1.5vw,1.3125rem)] leading-normal text-ink-2 text-pretty">{PRICING_COPY.subtitle}</p>
          <p className="text-[0.9375rem] text-ink-3">All prices are in Indian rupees{gst ? ' and include GST' : ''}.</p>

          <div className="inline-flex flex-wrap items-center justify-center rounded-full bg-surface-2 p-1 text-[0.9375rem]">
            <div role="radiogroup" aria-label="Billing period" className="inline-flex">
              {(['month', 'year'] as const).map((i) => (
                <button
                  key={i}
                  role="radio"
                  aria-checked={interval === i}
                  onClick={() => setInterval(i)}
                  className={cn('min-h-11 rounded-full px-5 font-semibold transition-colors', interval === i ? 'bg-raised text-ink' : 'text-ink-2 hover:text-ink')}
                >
                  {i === 'month' ? 'Monthly' : 'Yearly'}
                </button>
              ))}
            </div>
            {yearlySaving > 0 && <span className="px-3 text-sm font-semibold text-ok">Save up to {yearlySaving}% yearly</span>}
          </div>
        </section>

        <section className={cn(WRAP, 'mt-[clamp(40px,5vw,72px)]')}>
          {plans.isPending ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy aria-label="Loading plans">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[28rem] w-full !rounded-[28px]" />)}
            </div>
          ) : plans.isError ? (
            <Alert tone="error" action={<Button size="sm" onClick={() => void plans.refetch()}>Try again</Button>}>
              Could not load plans. {errorMessage(plans.error)}
            </Alert>
          ) : (
            <ul className={cn('grid items-stretch rounded-[28px] bg-surface max-md:gap-2', list.length >= 4 ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3')}>
            {list.map((plan) => {
              const price = plan.prices[interval]
              const isPayg = plan.code === 'payg'
              const isFree = price == null && !isPayg
              const isCurrent = current === plan.code && (isFree || isPayg || currentInterval === interval)
              const onThisPlan = current === plan.code
              const popular = plan.code === POPULAR_PLAN
              const label = !signedIn || current === 'free' || !current
                ? 'Upgrade'
                : changeDirection(plans.data, current, currentInterval, plan, interval) === 'upgrade' ? 'Upgrade' : 'Downgrade'
              return (
                <li
                  key={plan.code}
                  data-plan={plan.code}
                  className={cn(
                    'relative flex flex-col p-[clamp(24px,3vw,40px)]',
                    // the popular plan is the inverted card that stands proud of the band
                    popular ? 'invert-card rounded-[28px] bg-ink text-canvas md:-my-3.5 md:py-[calc(clamp(24px,3vw,40px)+14px)]' : onThisPlan && 'rounded-[28px] shadow-[inset_0_0_0_2px_var(--accent)]',
                  )}
                >
                  {popular && <p className="mb-2 text-[0.8125rem] font-semibold text-ink-3">{PRICING_COPY.popular}</p>}
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-2xl font-medium tracking-[-0.02em]">{planCopy(plan.code).name}</h2>
                    {onThisPlan && <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">Current plan</span>}
                  </div>
                  <p className="mt-1 min-h-11 text-[0.9375rem] text-ink-2">{planCopy(plan.code).bestFor}</p>

                  <div className="mt-5 min-h-[5.5rem]">
                    {isPayg ? (
                      <>
                        <p className="text-3xl font-medium leading-tight tracking-tight">{WORDS.paygPrice}</p>
                        <p className="mt-1 text-xs text-ink-3">{PRICING_COPY.paygTagline}</p>
                      </>
                    ) : (
                      <>
                        <p className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[clamp(2.5rem,4.4vw,3.75rem)] font-medium leading-none tracking-[-0.045em]">{isFree ? '₹0' : formatPaise(price!)}</span>
                          {!isFree && <span className="text-sm text-ink-3">/ {interval === 'year' ? 'year' : 'month'}</span>}
                        </p>
                        {(isFree || gst) && <p className="mt-1 text-xs text-ink-3">{isFree ? 'Free forever' : 'Includes GST'}</p>}
                      </>
                    )}
                  </div>

                  <div className="mt-5">
                    {isPayg ? (
                      <Button variant="primary" size="lg" className="w-full" onClick={() => (signedIn ? setTopup(true) : navigate('/signup', { state: { from: '/pricing' } }))}>{PAYG_COPY.topUp}</Button>
                    ) : isFree && !signedIn ? (
                      <Link to="/signup" state={{ from: '/pricing' }} className={buttonClass('primary', 'lg', 'w-full')}>Start free</Link>
                    ) : isFree ? (
                      <Button size="lg" className="w-full" disabled>{onThisPlan ? 'Current plan' : 'Free'}</Button>
                    ) : (
                      <Button
                        variant={isCurrent || !popular ? 'secondary' : 'primary'}
                        size="lg"
                        className="w-full"
                        disabled={isCurrent}
                        onClick={() => choose(plan)}
                        aria-label={isCurrent ? `${cap(plan.code)}: current plan` : `${label} to ${cap(plan.code)}`}
                      >
                        {isCurrent ? 'Current plan' : label}
                      </Button>
                    )}
                  </div>

                  <hr className="my-6 border-line" />
                  {models && (
                    <div className="mb-4" data-testid="models-included">
                      <p className="mb-1.5 text-sm font-medium text-ink">{PRICING_COPY.included}</p>
                      <ul className="space-y-1 text-sm text-ink-2" aria-label={`${planCopy(plan.code).name} models`}>
                        {includedByGroup(plan, models).map((g) => (
                          <li key={g.group} data-group={g.group}>{includedLine(g)}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <ul className="text-[0.9375rem]" aria-label={`${planCopy(plan.code).name} highlights`}>
                    {HIGHLIGHTS.map(([key, text]) => (
                      <li key={key} className="flex justify-between gap-4 border-t border-line py-2.5 first:border-0">
                        <span className="text-ink-2">{text}</span>{' '}
                        <span className="text-right font-semibold">{cells[key]?.[plan.code]}</span>
                      </li>
                    ))}
                  </ul>

                  {isPayg && plan.payg && (
                    <div className="mt-5 space-y-3 text-sm" data-testid="payg-card">
                      <p className="text-ink-2">{PAYG_COPY.how}</p>
                      <ul className="flex flex-wrap gap-2" aria-label="Credit packs">
                        {plan.payg.topup_packs.map((k) => (
                          <li key={k.code} className="rounded-full bg-surface-2 px-3 py-1.5 font-medium">{formatPaise(k.price_paise)}</li>
                        ))}
                      </ul>
                      <p className="text-xs text-ink-3">{gst && 'Prices include GST. '}{PAYG_COPY.ultra} {PAYG_COPY.validity(plan.payg.credit_validity_months)}</p>
                    </div>
                  )}
                </li>
              )
            })}
            </ul>
          )}
        </section>

        {plans.data && <div className={cn(WRAP, 'mt-[clamp(72px,9vw,120px)]')}><ComparisonTable plans={list} models={models} /></div>}

        {plans.data && models && <div className={cn(WRAP, 'mt-[clamp(72px,9vw,120px)]')}><WhichModel plans={list} models={models} /></div>}

        <div className={cn(WRAP, 'mt-[clamp(72px,9vw,120px)]')}>
          <section className="grid gap-8 border-t border-line pt-[clamp(56px,7vw,96px)] min-[861px]:grid-cols-[4fr_8fr]" aria-labelledby="faq-title">
            <h2 id="faq-title" className={h2}>Questions</h2>
            <div>
              {PRICING_COPY.questions.map((f, i) => (
                <details key={f.q} open={i === 0} className="border-b border-line">
                  <summary className="cursor-pointer py-5 font-semibold">{f.q}</summary>
                  <p className="max-w-[62ch] pb-5 text-ink-2">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
          <p className="mt-10 text-center text-[0.8125rem] text-ink-3">{PRICING_COPY.footnote}</p>
        </div>
      </main>
      <SiteFooter signIn={false} />

      {topup && <TopupDialog onClose={() => setTopup(false)} />}
      {checkout && <CheckoutDialog kind={checkout.kind} plan={checkout.plan} interval={interval} onClose={() => setCheckout(null)} />}
    </div>
  )
}

/** Every row of the plan sheet. The Pay as you Go column is there only when the API lists that plan. */
function ComparisonTable({ plans, models }: { plans: PlanEntry[]; models?: CatalogModel[] }) {
  const rows = buildRows(plans, models)
  return (
    <section aria-labelledby="compare-title">
      <h2 id="compare-title" className="text-[clamp(2rem,4.2vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance">Compare plans</h2>
      <p className="mt-3 text-ink-2">Everything each plan includes, side by side.</p>
      <div className="relative mt-8 overflow-x-auto" role="region" aria-label="Plan comparison table" tabIndex={0}>
        <table className="w-full min-w-[34rem] border-collapse text-left text-[0.9375rem]">
          <thead>
            <tr className="border-b border-ink">
              <th scope="col" className="sticky left-0 z-10 w-[34%] bg-canvas py-4 pr-4 font-semibold"><span className="sr-only">Feature</span></th>
              {plans.map((p) => (
                <th key={p.code} scope="col" className="py-4 pr-4 text-[1.0625rem] font-semibold">{planCopy(p.code).name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-row={r.key} className="border-b border-line align-top">
                <th scope="row" className="sticky left-0 z-10 bg-canvas py-3.5 pr-4 font-normal text-ink-2">{r.label}</th>
                {plans.map((p) => {
                  const v = r.cells[p.code]
                  return (
                    <td key={p.code} data-plan={p.code} className="py-3.5 pr-4 font-medium text-ink">
                      {v === WORDS.yes ? (
                        <span className="inline-flex items-center gap-1.5 text-ok"><Check className="size-4" aria-hidden />{v}</span>
                      ) : v === WORDS.no ? (
                        <span className="inline-flex items-center text-ink-3"><Minus className="size-4" aria-hidden /><span className="sr-only">{v}</span></span>
                      ) : (
                        v
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** The four groups in plain words, and which plans include each. Names and plans come from the API. */
function WhichModel({ plans, models }: { plans: PlanEntry[]; models: CatalogModel[] }) {
  const subscribable = subscribablePlans(plans)
  return (
    <section aria-labelledby="which-title" data-testid="which-model">
      <h2 id="which-title" className="text-[clamp(2rem,4.2vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance">{PRICING_COPY.whichTitle}</h2>
      <p className="mt-3 text-ink-2">{PRICING_COPY.whichIntro}</p>
      <ul className="mt-8 grid gap-x-10 sm:grid-cols-2">
        {GROUP_ORDER.map((group) => {
          const inGroup = models.filter((m) => m.group === group)
          if (!inGroup.length) return null
          const names = subscribable.filter((p) => inGroup.some((m) => planIncludes(p, m))).map((p) => {
            const part = inGroup.filter((m) => planIncludes(p, m)).length
            return planCopy(p.code).name + (part < inGroup.length ? ' (some of these)' : '')
          })
          const where = group === 'ultra' || !names.length ? `${WORDS.withCredits} on any plan` : `Included with ${joinNames(names)}`
          return (
            <li key={group} data-group={group} className="border-t border-line py-7">
              <h3 className="text-2xl font-medium tracking-[-0.025em]">{groupLabel(group)}</h3>
              <p className="mt-1 text-sm text-ink-2">{GROUP_DESCRIPTIONS[group]}</p>
              <p className="mt-2 text-xs text-ink-3">{inGroup.map((m) => m.label).join(', ')}</p>
              <p className="mt-2 text-sm font-medium">{where}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
