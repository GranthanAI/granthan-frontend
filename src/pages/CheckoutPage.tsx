import { useCallback } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button } from '@/components/ui/primitives'
import { FullScreenLoader } from '@/components/ui/FullScreenLoader'
import { Checkout, type CheckoutKind } from '@/features/billing/CheckoutDialog'
import { usePlans } from '@/features/billing/hooks'
import { errorMessage } from '@/lib/errors'

const KINDS: CheckoutKind[] = ['subscribe', 'change', 'resume']

/** /checkout?kind=subscribe|change|resume&plan=&interval=. The plan and every amount still come from billing. */
export function CheckoutPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const plans = usePlans()
  const kind = KINDS.find((k) => k === params.get('kind')) ?? 'subscribe'
  const interval = params.get('interval') === 'year' ? 'year' : 'month'
  const leave = useCallback(() => navigate(kind === 'resume' ? '/settings/billing' : '/pricing', { replace: true }), [navigate, kind])

  if (kind === 'resume') return <Checkout kind="resume" interval={interval} onClose={leave} />
  if (plans.isPending) return <FullScreenLoader label="Loading your plan…" />
  if (plans.isError)
    return (
      <main className="mx-auto max-w-md p-6">
        <Alert tone="error" action={<Button size="sm" onClick={() => void plans.refetch()}>Try again</Button>}>
          Could not load plans. {errorMessage(plans.error)}
        </Alert>
      </main>
    )
  // only a plan billing sells at this interval can be checked out
  const plan = plans.data.plans.find((p) => p.code === params.get('plan') && p.prices[interval] != null)
  if (!plan) return <Navigate to="/pricing" replace />
  return <Checkout key={`${kind}-${plan.code}-${interval}`} kind={kind} plan={plan} interval={interval} onClose={leave} />
}
