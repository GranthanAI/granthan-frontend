import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './load-tolerant'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminHome } from '@/features/admin/AdminHome'
import { AdminLayout } from '@/features/admin/AdminLayout'
import { OverviewPage } from '@/features/admin/OverviewPage'
import { codeText, compare, countryName, estimateNextMonth, growth, nextMonth, percent, rupees, shortDay } from '@/features/admin/analytics'
import { ticks } from '@/features/admin/charts'
import { useAuthStore } from '@/stores/auth.store'
import { mePro } from './billing-fixtures'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const day = (i: number) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)
const month = (i: number) => new Date(Date.UTC(2026, i, 1)).toISOString().slice(0, 10)

const users = (days: number) => ({
  today: day(2 * days - 1), days, totals: { users: 1500, verified: 1400, deleted: 20 },
  daily: Array.from({ length: 2 * days }, (_, i) => ({ day: day(i), sign_ups: i < days ? 1 : 2, sign_ins: 4, active_users: 3 })),
  monthly: Array.from({ length: 13 }, (_, i) => ({ month: month(i), sign_ups: 10 * i, onboarded: 10 * i, sign_ins: 5, active_users: 5, deleted: 0 })),
  active: { current: 90, previous: 100 },
  countries: [{ country: 'IN', sign_ins: 80, users: 40 }, { country: null, sign_ins: 15, users: 9 }, { country: 'US', sign_ins: 5, users: 2 }],
  retention: {
    returned: [{ day: 1, users: 100, returned: 60 }, { day: 30, users: 50, returned: 20 }, { day: 90, users: 0, returned: 0 }],
    stay: { users: 50, average_days: 21.4, median_days: 12 },
    cohorts: [{ month: '2026-11-01', size: 10, active: [10, 4] }, { month: '2026-12-01', size: 5, active: [5] }],
  },
})
const moneyRow = { refunds_paise: 0, fees_paise: 200, payments: 1, payers: 1, cost_micro_inr: 1_000_000, answers: 7 }
const money = (days: number, simulated = 0) => ({
  today: day(2 * days - 1), days, totals: { gross_paise: 10_000_000, refunds_paise: 500_000, payments: 70, paying_accounts: 33, simulated_paise: simulated },
  daily: Array.from({ length: 2 * days }, (_, i) => ({ ...moneyRow, day: day(i), gross_paise: i < days ? 10_000 : 15_000 })),
  monthly: Array.from({ length: 13 }, (_, i) => ({ ...moneyRow, month: month(i), gross_paise: 0 })),
  weekly: Array.from({ length: 13 }, (_, i) => ({ ...moneyRow, week: day(7 * i), gross_paise: 70_000 })),
  ai_by_provider: [{ key: 'openai', cost_micro_inr: 9_000_000, events: 20 }, { key: 'groq', cost_micro_inr: 1_000_000, events: 5 }],
  ai_by_model: [{ key: 'gpt-6-luna', cost_micro_inr: 9_000_000, events: 20, tokens: 12_000 }],
  by_purpose: [{ key: 'topup', gross_paise: 29_900, payments: 1 }], subscriptions: [{ plan: 'pro', subscriptions: 12, seats: 12, monthly_paise: 1_198_800 }],
})
const requests = (days: number) => ({
  days, counted_since: day(days + 2),
  daily: Array.from({ length: 2 * days }, (_, i) => ({ day: day(i), requests: 100, server_errors: i === 2 * days - 1 ? 3 : 0, client_errors: 9 })),
  errors: [{ status: 503, method: 'GET', area: 'conversations', count: 3, last_seen: '2026-12-31T10:00:00Z' }, { status: 401, method: 'GET', area: 'auth', count: 900, last_seen: null }],
})
const files = (days: number) => ({ daily: Array.from({ length: 2 * days }, (_, i) => ({ day: day(i), uploads: 1, failed: 0 })), reasons: [{ code: 'DOCUMENT_TIMEOUT', count: 4, last_seen: '2026-12-31T10:00:00Z' }] })
const answers = (days: number) => ({ answers_known: true, daily: Array.from({ length: 2 * days }, (_, i) => ({ day: day(i), answer: i === 0 ? 2 : 0, animation: 0, export: 0 })), reasons: [{ area: 'answer', code: 'TIMEOUT', count: 1, last_day: '2026-12-31' }] })

function mock(change: Record<string, (days: number) => Response> = {}) {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input)
    const path = url.pathname.replace('/api/v1', '')
    const days = Number(url.searchParams.get('days'))
    calls.push(path + url.search)
    if (change[path]) return change[path](days)
    if (path === '/auth/me') return json(200, { id: 's', email: 's@example.com', is_email_verified: true, status: 'ACTIVE', role: 'support' })
    if (path === '/billing/me') return json(200, mePro)
    if (path === '/auth/admin/analytics') return json(200, users(days))
    if (path === '/billing/admin/analytics') return json(200, money(days))
    if (path === '/admin/errors') return json(200, requests(days))
    if (path === '/files/admin/failures') return json(200, files(days))
    if (path === '/feedback/admin/failures') return json(200, answers(days))
    return json(404, {})
  }))
  return calls
}

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/admin']}>
      <Routes><Route path="/admin" element={<AdminLayout />}><Route index element={<AdminHome />} /><Route path="overview" element={<OverviewPage />} /></Route></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)
const tile = async (name: string) => screen.findByRole('group', { name })

beforeEach(() => useAuthStore.setState({ status: 'authenticated', accessToken: 't', user: null, expired: false }))
afterEach(() => vi.unstubAllGlobals())

describe('the sums behind the page', () => {
  it('compares the later half of the days with the earlier half', () => {
    expect(compare([1, 2, 3, 4], (n) => n)).toEqual({ previous: 3, current: 7 })
  })
  it('growth is a fraction, and nothing when there was nothing before', () => {
    expect(growth({ current: 150, previous: 100 })).toBe(0.5)
    expect(growth({ current: 5, previous: 0 })).toBeNull()
  })
  it('estimates next month from full months only', () => {
    expect(estimateNextMonth([0, 5, 10, 20, 30, 1])).toEqual({ value: 50, months: 3 }) // 5 began part-way, 1 is in progress
    expect(estimateNextMonth([7, 10, 10, 10, 0])).toEqual({ value: 10, months: 3 })
    expect(estimateNextMonth([9, 30, 15, 0, 0])!.value).toBe(0)
    expect(estimateNextMonth([0, 0, 5, 10, 3])).toBeNull()
    expect(estimateNextMonth([0, 0, 0])).toBeNull()
  })
  it('axis steps are round and cover the largest value', () => {
    expect(ticks(0)).toEqual([0, 1])
    expect(ticks(3)).toEqual([0, 1, 2, 3])
    expect(ticks(87)).toEqual([0, 50, 100])
    for (const n of [1, 9, 11, 99, 1234, 987654]) expect(ticks(n).at(-1)).toBeGreaterThanOrEqual(n)
  })
  it('names things for people', () => {
    expect([countryName('IN'), countryName(null), codeText('DOCUMENT_TIMEOUT'), rupees(14_990_000), percent(0.054), nextMonth('2026-12-01'), shortDay('2027-01-01')])
      .toEqual(['India', 'Not recorded', 'Document timeout', '₹1,49,900', '5.4%', '2027-01-01', '1 Jan'])
  })
})

describe('the overview page', () => {
  it('opens first, and shows the key figures with their growth', async () => {
    mock()
    show()
    expect(await tile('Total earnings, all time')).toHaveTextContent('₹95,000')
    await waitFor(() => expect(screen.getByRole('group', { name: 'Total earnings, all time' })).toHaveTextContent('₹95,000'))
    expect(await tile('Earnings, last 30 days')).toHaveTextContent('₹4,500+50% vs the 30 days before')
    expect(await tile('Users')).toHaveTextContent('1,500')
    expect(await tile('Active users, last 30 days')).toHaveTextContent('90-10%')
    expect(await tile('Onboarded this month')).toHaveTextContent('120110 in all of last month')
    expect(await tile('Onboarded next month (estimate)')).toHaveTextContent('~130')
    expect(await tile('Still here after 30 days')).toHaveTextContent('40%20 of 50 users')
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()
  })

  it('shows countries, retention and growth in tables and lists', async () => {
    mock()
    show()
    const countries = await screen.findByRole('list', { name: 'Sign-ins by country' })
    expect(within(countries).getAllByRole('listitem').map((x) => x.textContent)).toEqual([
      expect.stringContaining('India80, 80% of sign-ins, 40 users'), expect.stringContaining('United States5'), expect.stringContaining('Not recorded15')])
    expect(screen.getByRole('list', { name: 'Users who came back' })).toHaveTextContent('90 days laterToo early')
    expect(screen.getByText('21 days')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Retention by month joined' })).getByText('40%')).toBeInTheDocument()
    const growthTable = screen.getByRole('table', { name: 'Growth and next month' })
    const row = within(growthTable).getByRole('row', { name: /^Sign-ups/ })
    expect(row).toHaveTextContent('6030+100%110+10%120about 130')
    expect(within(growthTable).getByRole('row', { name: /^Earnings/ })).toHaveTextContent('Not enough months yet')
  })

  it('sets earnings against AI spend by day, week and month', async () => {
    mock()
    show()
    expect(await tile('AI spend, last 30 days')).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Money in and out' })
    // 150 earned, 1 on AI, 2 in fees, 7 answers
    expect(within(table).getByRole('row', { name: /^Today/ })).toHaveTextContent('Today₹150₹1.00₹2.00₹1471' + '7₹0.14')
    expect(within(table).getByRole('row', { name: /^This week/ })).toHaveTextContent('₹700')
    expect(within(table).getByRole('row', { name: /^Last month/ })).toHaveTextContent('₹0₹1.00₹2.00-₹3.00')
    const chart = screen.getByRole('img', { name: /^Earnings and AI spend/ })
    const at = (label: string) => { fireEvent.keyDown(chart, { key: 'ArrowLeft' }); expect(screen.getByTestId('chart-tip')).toHaveTextContent(label); fireEvent.keyDown(chart, { key: 'Escape' }) }
    at('₹150 Earnings₹1.00 AI spend')
    await userEvent.click(screen.getByRole('radio', { name: 'Weekly' }))
    at('₹700 Earnings')
    await userEvent.click(screen.getByRole('radio', { name: 'Monthly' }))
    at('Jan 27₹0 Earnings')
    expect(screen.getByRole('list', { name: 'AI spend by provider' })).toHaveTextContent('openai₹9.00, 90% of AI spend, 20 calls')
    expect(screen.getByRole('list', { name: 'AI spend by model' })).toHaveTextContent('gpt-6-luna')
  })

  it('lists failures before refused requests, in plain words', async () => {
    mock()
    show()
    const table = await screen.findByRole('table', { name: 'Errors' })
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(5))
    expect(within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').slice(0, 4).map((c) => c.textContent))).toEqual([
      ['Failed', 'Uploaded files', 'Document timeout', '4'], ['Failed', 'Conversations', 'The service was unreachable (503, GET)', '3'],
      ['Failed', 'Answers', 'Timeout', '1'], ['Refused', 'Auth', 'Not signed in, or the sign-in expired (401, GET)', '900']])
  })

  it('a chart can be read with the keyboard, the pointer and as a table', async () => {
    mock()
    show()
    const chart = await screen.findByRole('img', { name: /^Sign-ins and active users per day/ })
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByTestId('chart-tip')).toHaveTextContent('29 Jan4 Sign-ins3 Active users')
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(screen.queryByTestId('chart-tip')).toBeNull()
    fireEvent.pointerMove(chart, { clientX: 60 })
    expect(screen.getByTestId('chart-tip')).toHaveTextContent('31 Dec')
    expect(screen.getByRole('table', { name: 'Sign-ups per day', hidden: true })).toBeInTheDocument()
  })

  it('changing the period asks for it', async () => {
    const calls = mock()
    show()
    await userEvent.click(await screen.findByRole('radio', { name: '7 days' }))
    await tile('Earnings, last 7 days')
    await waitFor(() => expect(calls.filter((c) => c.endsWith('days=7'))).toHaveLength(5))
  })

  it('one service being down leaves the rest readable', async () => {
    mock({ '/billing/admin/analytics': () => json(503, { detail: 'down' }), '/admin/errors': () => json(503, { detail: 'down' }) })
    show()
    expect(await screen.findByText(/Earnings could not be loaded/)).toBeInTheDocument()
    expect(await screen.findByText(/Request errors could not be loaded/)).toBeInTheDocument()
    expect(await tile('Users')).toHaveTextContent('1,500')
    expect(await screen.findByRole('table', { name: 'Errors' })).toHaveTextContent('Document timeout')
  })

  it('says when earnings are simulated', async () => {
    mock({ '/billing/admin/analytics': (days) => json(200, money(days, 4_444_300)) })
    show()
    expect(await screen.findByText(/₹44,443 of the earnings came from the payment simulator/)).toBeInTheDocument()
  })
})
