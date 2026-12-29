import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './load-tolerant'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BillingSettings } from '@/components/settings/BillingSettings'
import { CreditsSettings } from '@/components/settings/CreditsSettings'
import { PlanEditorPage } from '@/features/admin/PlanEditorPage'
import { CheckoutDialog } from '@/features/billing/CheckoutDialog'
import { TopupDialog } from '@/features/billing/TopupDialog'
import { PricingPage } from '@/pages/PricingPage'
import { useAuthStore } from '@/stores/auth.store'
import type { PlanEntry } from '@/types/billing'
import { FREE_LIMITS, mePro, modelsFree, plansResponse } from './billing-fixtures'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const payg: PlanEntry = {
  code: 'payg', version: 1, rank: 0, prices: {}, groups: ['fast'], extra_models: [], limits: FREE_LIMITS,
  payg: {
    unit_prices: { fast: 20 }, topup_packs: [{ code: 'ind_199', price_paise: 19900 }], credit_validity_months: 12,
    storage_over_10gb_per_gb_month: 1000, long_message_tokens: 32000, no_credit_fast_per_day: 10, max_messages_per_minute: 30,
  },
}
const pro = plansResponse.plans.find((p) => p.code === 'pro')!
const CATALOG = {
  catalog_version: '2026-11-15', currency: 'INR', gst_inclusive: true, model_groups: { fast: [], smart: [], best: [], ultra: [] }, base_limits: FREE_LIMITS,
  plans: [{ code: 'pro', rank: 1, default_group: 'fast', prices: { month: 49900, year: 499000 }, models: { groups: ['fast'], extra: [] }, limits: FREE_LIMITS }],
}

interface Call { method: string; path: string; body: Record<string, unknown> | null }
function mock(registered: boolean, profile: { billing_email?: string; gstin?: string | null; legal_name?: string | null } = {}) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname.replace('/api/v1', '')
    const method = init?.method ?? 'GET'
    const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null
    calls.push({ method, path, body })
    if (path === '/billing/plans') return json(200, { ...plansResponse, gst_registered: registered, gst_inclusive: registered, plans: [...plansResponse.plans, payg] })
    if (path === '/billing/me') return json(200, mePro)
    if (path === '/billing/me/models') return json(200, modelsFree)
    if (path === '/billing/invoices') return json(200, { invoices: [] })
    if (path === '/billing/gst-states') return json(200, { states: [{ code: '10', name: 'Bihar' }, { code: '27', name: 'Maharashtra' }] })
    if (path === '/billing/me/billing-profile')
      return method === 'PUT' ? json(200, { ...body, state_name: 'x' }) : json(200, { billing_email: 'a@example.com', state_code: '27', state_name: 'Maharashtra', gstin: null, legal_name: null, ...profile })
    if (path === '/auth/me') return json(200, { id: 'u', email: 'a@example.com', is_email_verified: true, status: 'ACTIVE', role: 'billing_admin' })
    if (path === '/billing/wallet') return json(200, { wallet: { balance_paise: 100, monthly_cap_paise: null, month_to_date_paise: 0, lots: [] } })
    if (path === '/billing/wallet/transactions') return json(200, { transactions: [] })
    if (path === '/billing/admin/catalog') return json(200, { catalog: CATALOG, catalog_version: '2026-11-15', source: 'yaml', published_at: null, plan_versions: [] })
    if (path === '/billing/admin/model-prices') return json(200, { prices: [] })
    return json(404, { detail: 'not mocked' })
  }))
  return calls
}

const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )

const pageText = () => document.body.textContent ?? ''

beforeEach(() => useAuthStore.setState({ status: 'authenticated', accessToken: 'tok', user: null, expired: false }))
afterEach(() => vi.unstubAllGlobals())

const screens: Array<{ name: string; ui: () => React.ReactElement; ready: () => Promise<unknown>; registeredText: string[] }> = [
  {
    name: 'pricing page', ui: () => <PricingPage />,
    ready: async () => { await screen.findByRole('button', { name: /to Max/ }); await screen.findByTestId('payg-card') },
    registeredText: ['All prices are in Indian rupees and include GST.', 'Includes GST', 'Prices include GST.'],
  },
  {
    name: 'checkout dialog', ui: () => <CheckoutDialog kind="subscribe" plan={pro} interval="month" onClose={() => {}} />,
    ready: () => screen.findByRole('option', { name: /Bihar/ }),
    registeredText: ['incl. GST', 'GSTIN (optional)', 'Add it to get a GST invoice in your business name.'],
  },
  {
    name: 'top-up dialog', ui: () => <TopupDialog onClose={() => {}} />,
    ready: () => screen.findByRole('radio'),
    registeredText: ['incl. GST'],
  },
  {
    name: 'billing settings', ui: () => <BillingSettings />,
    ready: async () => { await screen.findByTestId('credits-summary'); await screen.findByLabelText('Billing email') },
    registeredText: ['Prices include GST.', 'GSTIN (optional)', 'The name on a GST invoice.', 'including GST', 'Cap in rupees (GST included)'],
  },
  {
    name: 'credits settings', ui: () => <CreditsSettings />,
    ready: () => screen.findByTestId('credits-summary'),
    registeredText: ['Pay as you Go credits, including GST.', 'Cap in rupees (GST included)'],
  },
  {
    name: 'admin price editor', ui: () => <Routes><Route path="*" element={<PlanEditorPage />} /></Routes>,
    ready: () => screen.findByRole('region', { name: 'Plan pro' }),
    registeredText: ['Price per month (₹, GST included)', 'Price per year (₹, GST included)'],
  },
]

describe.each(screens)('GST wording follows billing: $name', ({ ui, ready, registeredText }) => {
  it('a registered seller: the GST text', async () => {
    mock(true)
    wrap(ui())
    await ready()
    await waitFor(() => { for (const text of registeredText) expect(pageText()).toContain(text) })
  })

  it('an unregistered seller: no GST wording and no GSTIN field', async () => {
    const calls = mock(false)
    wrap(ui())
    await ready()
    await waitFor(() => expect(calls.some((c) => c.path === '/billing/plans')).toBe(true))
    await new Promise((r) => setTimeout(r, 50)) // let the plans answer reach the screen
    expect(pageText()).not.toMatch(/GST/)
  })
})

describe('an unregistered seller, checkout and saved details', () => {
  it('still asks for the state, without naming GST', async () => {
    mock(false, { billing_email: 'a@example.com' })
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const path = new URL(input).pathname.replace('/api/v1', '')
      if (path === '/billing/plans') return json(200, { ...plansResponse, gst_registered: false, gst_inclusive: false })
      if (path === '/auth/me') return json(200, { id: 'u', email: 'a@example.com', is_email_verified: true, status: 'ACTIVE' })
      return json(404, {})
    }))
    wrap(<CheckoutDialog kind="subscribe" plan={pro} interval="month" onClose={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹499' }))
    expect(await screen.findByText('Choose your state.')).toBeInTheDocument()
  })

  it('a GSTIN saved earlier that no longer fits the state is dropped, so the hidden field cannot block', async () => {
    const calls = mock(false, { gstin: '10ABCDE1234F1Z5', legal_name: 'Acme' })
    wrap(<CheckoutDialog kind="subscribe" plan={pro} interval="month" onClose={() => {}} />)
    await screen.findByRole('option', { name: /Bihar/ })
    await waitFor(() => expect(screen.getByLabelText('State (place of supply)')).toHaveValue('27'))
    await userEvent.click(screen.getByRole('button', { name: 'Pay ₹499' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/billing/checkout')).toBe(true))
    expect(calls.find((c) => c.path === '/billing/checkout')!.body).not.toHaveProperty('gstin')
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ gstin: null, legal_name: 'Acme' })
  })

  it('billing details keep a saved GSTIN that still fits', async () => {
    const calls = mock(false, { gstin: '27ABCDE1234F1Z5', legal_name: 'Acme' })
    wrap(<BillingSettings />)
    await waitFor(() => expect(screen.getByLabelText('Billing email')).toHaveValue('a@example.com'))
    await userEvent.click(screen.getByRole('button', { name: 'Save billing details' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ gstin: '27ABCDE1234F1Z5' })
  })
})
