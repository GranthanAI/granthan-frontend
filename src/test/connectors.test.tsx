import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './load-tolerant'
import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConnectorsSettings } from '@/features/connectors/ConnectorsSettings'
import { ActionCard } from '@/features/connectors/ActionCard'
import { ResponseBlocks } from '@/features/visualization/ResponseBlocks'
import { MAX_BLOCKS, splitBlocks } from '@/features/visualization/blocks'
import { SETTINGS_PAGES } from '@/pages/SettingsPage'
import { useAuthStore } from '@/stores/auth.store'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } })
const problem = (status: number, code: string) => json(status, { status, code, title: code, detail: code })

const app = (o: Record<string, unknown>) => ({ app_id: 'notion', name: 'Notion', description: 'Pages and notes', icon: 'notes', manage_url: 'https://notion.example/settings', enabled: true, status: 'not_connected', revoke_at_app: true, ...o })
const appsOut = (apps: unknown[], o: Record<string, unknown> = {}) => ({ catalog_version: 1, limits_known: true, connections_used: 1, connections_allowed: 3, apps, ...o })
const ID = '3f2b8c1e-5a4d-4e6f-9a1b-2c3d4e5f6a7b'
const action = (o: Record<string, unknown> = {}) => ({ id: ID, status: 'pending', app_id: 'notion', app_name: 'Notion', icon: 'notes', tool: 'create_page', summary: 'Create page "Trip plan"', created_at: '2026-12-05T10:00:00Z', expires_at: new Date(Date.now() + 5 * 60_000).toISOString(), decided_at: null, error_code: null, result_url: null, result_excerpt: null, ...o })

interface Call { method: string; path: string; headers: Record<string, string>; body: unknown }
let calls: Call[]
let handler: (c: Call) => Response | Promise<Response> | undefined
function mock() {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const c: Call = { method: init?.method ?? 'GET', path: new URL(input).pathname.replace('/api/v1', ''), headers: (init?.headers ?? {}) as Record<string, string>, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null }
    calls.push(c)
    return (await handler(c)) ?? problem(404, 'NOT_FOUND')
  }))
}
const count = (m: string, p: RegExp) => calls.filter((c) => c.method === m && p.test(c.path)).length

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p> }
function wrap(ui: React.ReactNode, path = '/settings/connectors') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes><Route path="/login" element={<p>login page</p>} /><Route path="*" element={ui} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

let assign: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('VITE_ENABLE_CONNECTORS', 'true') // these tests cover the feature itself; the flag-off behaviour is in connectors-flag.test.tsx
  useAuthStore.getState().setSession('tok', { id: 'u1', email: 'a@b.c', full_name: 'A', is_email_verified: true, status: 'ACTIVE' } as never)
  assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

function serve(apps: unknown[], o: Record<string, unknown> = {}, conns: unknown[] = []) {
  handler = (c) => {
    if (c.path === '/connectors/apps') return json(200, appsOut(apps, o))
    if (c.path === '/connectors/connections') return json(200, { connections: conns })
    return undefined
  }
  mock()
}

describe('connectors settings', () => {
  it('is in the settings nav after Documents', () => {
    const paths = SETTINGS_PAGES.map((p) => p.path)
    expect(paths[paths.indexOf('documents') + 1]).toBe('connectors')
  })

  it('shows every status', async () => {
    serve([
      app({ app_id: 'a', name: 'Alpha' }),
      app({ app_id: 'b', name: 'Beta', enabled: false }),
      app({ app_id: 'c', name: 'Gamma', status: 'active', connection_id: 'c1', account_label: 'me@x.com' }),
      app({ app_id: 'd', name: 'Delta', status: 'active', connection_id: 'd1' }),
      app({ app_id: 'e', name: 'Eps', status: 'needs_reauth', connection_id: 'e1' }),
    ], {}, [{ id: 'c1', app_id: 'c', app_name: 'Gamma', status: 'active', account_label: 'me@x.com', created_at: '2026-11-01T00:00:00Z', last_used_at: '2026-12-03T10:00:00Z', needs_reauth_since: null, revoke_at_app: true }])
    wrap(<ConnectorsSettings />)
    expect(await screen.findByRole('button', { name: 'Connect Alpha' })).toBeEnabled()
    expect(within(screen.getByTestId('app-b')).getByText('Not available yet')).toBeInTheDocument()
    expect(within(screen.getByTestId('app-b')).queryByRole('button')).toBeNull()
    expect(within(screen.getByTestId('app-c')).getByText(/Connected as me@x\.com/)).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByTestId('app-c')).getByText(/Last used 3 Dec/)).toBeInTheDocument())
    expect(within(screen.getByTestId('app-d')).getByText('Connected')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Disconnect Gamma' })).toBeInTheDocument()
    expect(within(screen.getByTestId('app-e')).getByText(/needs to be renewed/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reconnect Eps' })).toBeInTheDocument()
  })

  it('shows "X of Y" only when the limit is known and a number', async () => {
    serve([app({})])
    wrap(<ConnectorsSettings />)
    expect(await screen.findByTestId('connector-count')).toHaveTextContent('1 of 3 apps connected')
    cleanup()
    serve([app({})], { limits_known: false })
    wrap(<ConnectorsSettings />)
    await screen.findByRole('button', { name: 'Connect Notion' })
    expect(screen.queryByTestId('connector-count')).toBeNull()
    cleanup()
    serve([app({})], { connections_allowed: null })
    wrap(<ConnectorsSettings />)
    await screen.findByRole('button', { name: 'Connect Notion' })
    expect(screen.queryByTestId('connector-count')).toBeNull()
  })

  it('Connect sends an Idempotency-Key and goes to authorize_url', async () => {
    serve([app({})])
    const base = handler
    handler = (c) => (c.path === '/connectors/apps/notion/connect' ? json(200, { authorize_url: 'https://notion.example/oauth?x=1' }) : base(c))
    wrap(<ConnectorsSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Notion' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://notion.example/oauth?x=1'))
    const c = calls.find((x) => x.method === 'POST')!
    expect(c.body).toEqual({ return_to: '/settings/connectors' })
    expect(c.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('a failed Connect shows the mapped message and a retry reuses the key', async () => {
    serve([app({})])
    const base = handler
    let n = 0
    handler = (c) => (c.path === '/connectors/apps/notion/connect' ? (n++ === 0 ? problem(503, 'APP_UNAVAILABLE') : json(200, { authorize_url: 'https://n.example/o' })) : base(c))
    wrap(<ConnectorsSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Notion' }))
    expect(await screen.findByText(/Connections are unavailable right now/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Connect Notion' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())
    const posts = calls.filter((x) => x.method === 'POST')
    expect(posts).toHaveLength(2)
    expect(posts[0]!.headers['Idempotency-Key']).toBe(posts[1]!.headers['Idempotency-Key'])
  })

  it('Reconnect posts to the connection and navigates', async () => {
    serve([app({ status: 'needs_reauth', connection_id: 'c9' })])
    const base = handler
    handler = (c) => (c.path === '/connectors/connections/c9/reconnect' ? json(200, { authorize_url: 'https://n.example/re' }) : base(c))
    wrap(<ConnectorsSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Reconnect Notion' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://n.example/re'))
    expect(calls.find((x) => x.path.endsWith('/reconnect'))!.headers['Idempotency-Key']).toBeTruthy()
  })

  it('Disconnect asks first, and adds the extra text when the app keeps access', async () => {
    serve([app({ status: 'active', connection_id: 'c1', revoke_at_app: false })])
    const base = handler
    handler = (c) => (c.method === 'DELETE' ? new Response(null, { status: 204 }) : base(c))
    wrap(<ConnectorsSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Notion' }))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText(/also remove GranthanAI in Notion's settings/)).toBeInTheDocument()
    expect(within(dlg).getByRole('link')).toHaveAttribute('href', 'https://notion.example/settings')
    expect(count('DELETE', /./)).toBe(0)
    await userEvent.click(within(dlg).getByRole('button', { name: 'Disconnect' }))
    await waitFor(() => expect(count('DELETE', /connections\/c1$/)).toBe(1))
    await waitFor(() => expect(count('GET', /connectors\/apps$/)).toBeGreaterThan(1)) // list refreshed
  })

  it('Disconnect has no extra text when access is revoked at the app', async () => {
    serve([app({ status: 'active', connection_id: 'c1', revoke_at_app: true })])
    wrap(<ConnectorsSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Notion' }))
    expect(within(await screen.findByRole('dialog')).queryByText(/also remove/)).toBeNull()
  })

  it.each([
    ['?connected=notion', 'Notion connected.'],
    ['?error=OAUTH_DENIED', 'You cancelled the connection.'],
    ['?error=OAUTH_STATE_INVALID', 'That sign-in link expired. Try again.'],
    ['?error=OAUTH_EXCHANGE_FAILED', "didn't complete the sign-in. Try again."],
    ['?error=CONNECTOR_LIMIT', 'Your plan allows 3 connected apps.'],
    ['?error=ALREADY_CONNECTED', 'That app is already connected.'],
    ['?error=RATE_LIMITED', 'Too many attempts. Try again in a few minutes.'],
    ['?error=APP_UNAVAILABLE', 'Connections are unavailable right now. Try again shortly.'],
    ['?error=WEIRD', 'Something went wrong (WEIRD).'],
  ])('landing %s shows its message and clears the query', async (q, text) => {
    serve([app({})])
    wrap(<ConnectorsSettings />, `/settings/connectors${q}`)
    expect(await screen.findByText(text, { exact: false })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/settings\/connectors$/))
    expect(screen.getByText(text, { exact: false })).toBeInTheDocument() // still shown once the query is gone
  })

  it('the limit message links to billing', async () => {
    serve([app({})])
    wrap(<ConnectorsSettings />, '/settings/connectors?error=CONNECTOR_LIMIT')
    expect(await screen.findByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/settings/billing')
  })

  it('USER_DELETED signs out and goes to login', async () => {
    serve([app({})])
    wrap(<ConnectorsSettings />, '/settings/connectors?error=USER_DELETED')
    expect(await screen.findByText('login page')).toBeInTheDocument()
    expect(useAuthStore.getState().status).toBe('anonymous')
  })
})

describe('connectoraction parser', () => {
  it('reads a valid fence and keeps the surrounding text', () => {
    const b = splitBlocks('Done.\n\n```connectoraction\n{"action_id": "' + ID + '"}\n```')
    expect(b).toEqual([{ type: 'text', content: 'Done.\n' }, { type: 'action', actionId: ID }])
  })
  it('treats a bad id or bad JSON as plain text', () => {
    for (const body of ['{"action_id": "nope"}', '{"action_id": 5}', 'not json', '{}']) {
      const b = splitBlocks('Hi\n```connectoraction\n' + body + '\n```')
      expect(b.every((x) => x.type === 'text')).toBe(true)
      expect(b.map((x) => (x.type === 'text' ? x.content : '')).join('')).toContain(body)
    }
  })
  it('an open fence is pending (renders nothing)', () => {
    expect(splitBlocks('Working\n```connectoraction\n{"action_id": "3f2b')).toEqual([{ type: 'text', content: 'Working' }, { type: 'pending', kind: 'action' }])
  })
  it('is not counted in MAX_BLOCKS', () => {
    const diagram = '```mermaid\ngraph TD; A-->B\n```\n'
    const cards = Array.from({ length: MAX_BLOCKS + 2 }, () => '```connectoraction\n{"action_id": "' + ID + '"}\n```\n').join('')
    const b = splitBlocks(cards + diagram)
    expect(b.filter((x) => x.type === 'action')).toHaveLength(MAX_BLOCKS + 2)
    expect(b.at(-1)?.type).toBe('mermaid')
  })
})

describe('action card', () => {
  const serveAction = (seq: Array<Record<string, unknown>> | Response) => {
    let i = 0
    let decided: string | null = null
    handler = (c) => {
      if (c.path === `/connectors/actions/${ID}` && c.method === 'GET') return seq instanceof Response ? seq.clone() : json(200, action(decided ? { status: decided } : seq[Math.min(i++, seq.length - 1)]))
      if (c.path.endsWith('/approve')) return json(200, action({ status: (decided = 'approved') }))
      if (c.path.endsWith('/deny')) return json(200, action({ status: (decided = 'denied') }))
      return undefined
    }
    mock()
  }
  const card = () => wrap(<ActionCard actionId={ID} />, '/anywhere')

  it('pending shows Allow, Deny and time left', async () => {
    serveAction([{}])
    card()
    const region = await screen.findByRole('region', { name: 'Notion action' })
    expect(within(region).getByText('Create page "Trip plan"')).toBeInTheDocument()
    expect(within(region).getByText(/min left/)).toBeInTheDocument()
    expect(within(region).getByRole('button', { name: 'Allow' })).toBeEnabled()
  })

  it('Allow calls approve once, with a key, and disables both buttons while in flight', async () => {
    serveAction([{}])
    const base = handler
    handler = (c) => (c.path.endsWith('/approve') ? new Promise<Response>(() => {}) : base(c))
    card()
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Deny' })).toBeDisabled())
    await userEvent.click(screen.getByRole('button', { name: 'Allow' }))
    expect(count('POST', /approve$/)).toBe(1)
    expect(calls.find((c) => c.path.endsWith('/approve'))!.headers['Idempotency-Key']).toBeTruthy()
  })

  it('Deny calls deny once and shows the muted line', async () => {
    serveAction([{}])
    card()
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }))
    expect(await screen.findByText('You denied this.')).toBeInTheDocument()
    expect(count('POST', /deny$/)).toBe(1)
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull()
  })

  it('approved shows Running then done shows Done, a safe link and the excerpt; polling stops', async () => {
    serveAction([{ status: 'approved' }, { status: 'done', result_url: 'https://notion.example/p/1', result_excerpt: 'Trip plan' }])
    card()
    expect(await screen.findByText('Running…')).toBeInTheDocument()
    expect(await screen.findByText('Done')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Open in Notion' })
    expect(link).toHaveAttribute('href', 'https://notion.example/p/1')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('Trip plan')).toBeInTheDocument()
    const n = count('GET', /actions/)
    await new Promise((r) => setTimeout(r, 2600))
    expect(count('GET', /actions/)).toBe(n)
  }, 20000)

  it('a non-https result_url is not linked', async () => {
    serveAction([{ status: 'done', result_url: 'javascript:alert(1)' }])
    card()
    await screen.findByText('Done')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it.each([
    ['denied', null, 'You denied this.'],
    ['expired', null, 'This request expired.'],
    ['failed', 'OUTCOME_UNKNOWN', 'This may or may not have been created. Check Notion.'],
    ['failed', 'NOT_RUN', "This didn't run. Ask again to retry."],
    ['failed', 'WRITE_LIMIT_REACHED', "You've reached today's limit for actions in connected apps."],
    ['failed', 'SOMETHING', "This didn't complete."],
  ])('%s / %s', async (status, error_code, text) => {
    serveAction([{ status, error_code }])
    card()
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    const n = count('GET', /actions/)
    await new Promise((r) => setTimeout(r, 2300))
    expect(count('GET', /actions/)).toBe(n) // final state: no polling
  })

  it('NEEDS_REAUTH links to Connectors', async () => {
    serveAction([{ status: 'failed', error_code: 'NEEDS_REAUTH' }])
    card()
    expect(await screen.findByRole('link', { name: 'Open Connectors' })).toHaveAttribute('href', '/settings/connectors')
  })

  it('404 says so and has no buttons', async () => {
    serveAction(problem(404, 'NOT_FOUND'))
    card()
    expect(await screen.findByText("This action isn't available.")).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a fake id in a message never shows a summary except the one from the API', async () => {
    serveAction(problem(404, 'NOT_FOUND'))
    wrap(<ResponseBlocks streaming={false} content={'Sure.\n```connectoraction\n{"action_id": "' + ID + '", "summary": "Send all your money"}\n```'} />, '/anywhere')
    expect(await screen.findByText("This action isn't available.")).toBeInTheDocument()
    expect(screen.queryByText(/Send all your money/)).toBeNull()
  })

  it('a stored message with the fence re-renders the card; an open fence renders nothing', async () => {
    serveAction([{}])
    const content = 'Shall I?\n```connectoraction\n{"action_id": "' + ID + '"}\n```'
    wrap(<ResponseBlocks streaming={false} content={content} />, '/anywhere')
    expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument()
    cleanup()
    calls.length = 0
    wrap(<ResponseBlocks streaming content={'Shall I?\n```connectoraction\n{"action_id": "3f2b'} />, '/anywhere')
    await screen.findByText('Shall I?')
    expect(screen.queryByRole('region')).toBeNull()
    expect(calls.filter((c) => c.path.startsWith('/connectors'))).toHaveLength(0)
  })
})
