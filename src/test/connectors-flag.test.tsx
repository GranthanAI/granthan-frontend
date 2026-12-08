import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './load-tolerant'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { buildRoutes } from '@/app/router'
import { connectorsEnabled } from '@/lib/config'
import { api } from '@/lib/api-client'
import { ConnectorsSettings } from '@/features/connectors/ConnectorsSettings'
import { connectorService } from '@/services/connector.service'
import { ResponseBlocks } from '@/features/visualization/ResponseBlocks'
import { SettingsLayout } from '@/pages/SettingsPage'
import { useAuthStore } from '@/stores/auth.store'

// The card itself is covered in connectors.test.tsx; here only whether it is mounted at all.
vi.mock('@/features/connectors/ActionCard', () => ({ ActionCard: ({ actionId }: { actionId: string }) => <p data-testid="action-card">{actionId}</p> }))

const ID = '3f2b8c1e-5a4d-4e6f-9a1b-2c3d4e5f6a7b'
const FENCE = 'Shall I?\n```connectoraction\n{"action_id": "' + ID + '"}\n```'
const USER = { id: 'u1', email: 'a@b.c', full_name: 'A', is_email_verified: true, status: 'ACTIVE' }
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

let paths: string[]
beforeEach(() => {
  paths = []
  useAuthStore.getState().setSession('tok', { ...USER } as never)
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const path = new URL(input).pathname.replace('/api/v1', '')
    paths.push(path)
    if (path === '/auth/me') return json(200, USER)
    if (path === '/connectors/apps') return json(200, { catalog_version: 1, limits_known: true, connections_used: 0, connections_allowed: 3, apps: [] })
    if (path === '/connectors/connections') return json(200, { connections: [] })
    return json(404, { detail: 'nope' })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const nav = () => render(<MemoryRouter initialEntries={['/settings/profile']}><SettingsLayout /></MemoryRouter>)
const blocks = (content: string) => render(<QueryClientProvider client={qc()}><MemoryRouter><ResponseBlocks streaming={false} content={content} /></MemoryRouter></QueryClientProvider>)
function openAt(path: string) {
  const router = createMemoryRouter(buildRoutes(), { initialEntries: [path] })
  render(<QueryClientProvider client={qc()}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}
const connectorPaths = () => paths.filter((p) => p.startsWith('/connectors'))

describe('VITE_ENABLE_CONNECTORS parsing', () => {
  it.each([[undefined, false], ['', false], ['false', false], ['0', false], ['nonsense', false], ['true', true], ['TRUE', true], ['1', true], ['yes', true], ['on', true], [' true ', true]])('%j -> %s', (v, want) => {
    vi.stubEnv('VITE_ENABLE_CONNECTORS', v as string)
    expect(connectorsEnabled()).toBe(want)
  })
})

describe('flag off (the default)', () => {
  beforeEach(() => { vi.stubEnv('VITE_ENABLE_CONNECTORS', 'false') })

  it('has no Connectors entry in the settings nav, but keeps the others', () => {
    nav()
    expect(screen.queryByRole('link', { name: 'Connectors' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Documents' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shared links' })).toBeInTheDocument()
  })

  it('redirects /settings/connectors to /settings (and on to the first page) without showing the page', async () => {
    const router = openAt('/settings/connectors')
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/profile'))
    expect(screen.queryByRole('heading', { name: /connectors/i })).toBeNull()
    await new Promise((r) => setTimeout(r, 50))
    expect(connectorPaths()).toEqual([])
  })

  it('a connectoraction fence renders nothing and never mounts the card', () => {
    const { container } = blocks(FENCE)
    expect(screen.getByText('Shall I?')).toBeInTheDocument()
    expect(screen.queryByTestId('action-card')).toBeNull()
    expect(container.textContent).not.toContain('connectoraction')
    expect(container.textContent).not.toContain(ID)
  })

  it('makes no /connectors request: not from the service, the hooks, the settings page or a message', async () => {
    const get = vi.spyOn(api, 'get')
    const post = vi.spyOn(api, 'post')
    const del = vi.spyOn(api, 'delete')
    for (const call of [
      () => connectorService.apps(), () => connectorService.connections(), () => connectorService.action(ID),
      () => connectorService.connect('notion'), () => connectorService.reconnect('c1'), () => connectorService.disconnect('c1'),
      () => connectorService.approve(ID), () => connectorService.deny(ID),
    ]) await expect(call()).rejects.toMatchObject({ name: 'ApiError', kind: 'not_found' })

    render(<QueryClientProvider client={qc()}><MemoryRouter><ConnectorsSettings /></MemoryRouter></QueryClientProvider>)
    blocks(FENCE)
    await new Promise((r) => setTimeout(r, 100))

    // ResponseBlocks legitimately reads /visualizations/config; only /connectors/* must be absent.
    for (const spy of [get, post, del]) expect(spy.mock.calls.filter(([p]) => String(p).startsWith('/connectors'))).toEqual([])
    expect(connectorPaths()).toEqual([])
  })
})

describe('flag on', () => {
  beforeEach(() => { vi.stubEnv('VITE_ENABLE_CONNECTORS', 'true') })

  it('shows the Connectors entry in the settings nav after Documents', () => {
    nav()
    const links = screen.getAllByRole('link').map((a) => a.textContent?.trim())
    expect(links[links.indexOf('Documents') + 1]).toBe('Connectors')
  })

  it('serves the Connectors page at /settings/connectors', async () => {
    const router = openAt('/settings/connectors')
    await waitFor(() => expect(connectorPaths()).toContain('/connectors/apps'))
    expect(router.state.location.pathname).toBe('/settings/connectors')
  })

  it('a connectoraction fence mounts the card', () => {
    blocks(FENCE)
    expect(screen.getByTestId('action-card')).toHaveTextContent(ID)
  })

  it('the service reaches the http client', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ apps: [] })
    await connectorService.apps()
    expect(get).toHaveBeenCalledWith('/connectors/apps', { signal: undefined })
  })
})
