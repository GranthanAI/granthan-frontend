import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { routes } from '@/app/router'
import { SecuritySettings } from '@/pages/SettingsPage'
import { NONCE_KEY } from '@/features/auth/google'
import { savePendingInvite } from '@/features/org/pendingInvite'
import { useAuthStore } from '@/stores/auth.store'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const USER = { id: 'u1', email: 'g@example.com', full_name: 'G User', is_email_verified: true, status: 'ACTIVE' }

type Init = { client_id: string; nonce: string; callback: (r: { credential?: string }) => void }
let inits: Init[] = []
const renderButton = vi.fn()

function installGoogle() {
  inits = []
  renderButton.mockClear()
  ;(window as unknown as { google: unknown }).google = {
    accounts: { id: { initialize: (c: Init) => inits.push(c), renderButton } },
  }
}

let posted: unknown[] = []
function mockApi(googleResponse: () => Response, me: object = USER) {
  posted = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname.replace('/api/v1', '')
    if (path === '/auth/google') {
      posted.push(JSON.parse(String(init?.body)))
      return googleResponse()
    }
    if (path === '/auth/me') return json(200, me)
    if (path === '/auth/me/identities/google') return json(200, { message: 'ok' })
    return json(404, { detail: 'nope' })
  }))
}

function openAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.getState().setAnonymous()
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-123.apps.googleusercontent.com')
  installGoogle()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  delete (window as unknown as { google?: unknown }).google
})

describe('Sign in with Google', () => {
  it('passes a nonce to initialize, sends it with the credential, then clears it', async () => {
    mockApi(() => json(200, { access_token: 'tok', token_type: 'bearer', expires_in: 900, is_new_user: false }))
    const router = openAt('/login')
    await waitFor(() => expect(inits).toHaveLength(1))
    expect(renderButton).toHaveBeenCalledTimes(1)
    const { nonce, client_id } = inits[0]!
    expect(client_id).toBe('client-123.apps.googleusercontent.com')
    expect(nonce).toMatch(/^[0-9a-f]{32}$/)
    expect(sessionStorage.getItem(NONCE_KEY)).toBe(nonce)

    inits[0]!.callback({ credential: 'google-id-token' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(posted).toEqual([{ credential: 'google-id-token', nonce }])
    expect(sessionStorage.getItem(NONCE_KEY)).toBeNull()
    expect(useAuthStore.getState().accessToken).toBe('tok') // stored like the email login
    expect(useAuthStore.getState().user?.email).toBe('g@example.com')
  })

  it('keeps the pendingOrgInvite handoff to /join/:token', async () => {
    savePendingInvite('inv-token-1')
    mockApi(() => json(200, { access_token: 'tok', token_type: 'bearer', expires_in: 900, is_new_user: true }))
    const router = openAt('/signup')
    await waitFor(() => expect(inits).toHaveLength(1))
    inits[0]!.callback({ credential: 'c' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/join/inv-token-1'))
  })

  it('401 GOOGLE_TOKEN_INVALID shows the retry copy, clears the nonce and arms a fresh one', async () => {
    mockApi(() => json(401, { detail: { code: 'GOOGLE_TOKEN_INVALID', message: 'Invalid Google token' } }))
    openAt('/login')
    await waitFor(() => expect(inits).toHaveLength(1))
    const first = inits[0]!.nonce
    inits[0]!.callback({ credential: 'bad' })
    expect(await screen.findByText("Google sign-in didn't work. Try again.")).toBeInTheDocument()
    await waitFor(() => expect(inits).toHaveLength(2))
    expect(inits[1]!.nonce).not.toBe(first)
    expect(sessionStorage.getItem(NONCE_KEY)).toBe(inits[1]!.nonce)
    expect(useAuthStore.getState().status).toBe('anonymous')
  })

  it('429 shows the rate-limit copy with the Retry-After seconds', async () => {
    mockApi(() => json(429, { detail: 'slow down' }, { 'Retry-After': '42' }))
    openAt('/login')
    await waitFor(() => expect(inits).toHaveLength(1))
    inits[0]!.callback({ credential: 'c' })
    expect(await screen.findByText(/Too many sign-in attempts. Please wait 42 seconds/)).toBeInTheDocument()
  })

  it('a suspended account shows the server message, as the email login does', async () => {
    mockApi(() => json(403, { detail: 'Account is suspended' }))
    openAt('/login')
    await waitFor(() => expect(inits).toHaveLength(1))
    inits[0]!.callback({ credential: 'c' })
    expect(await screen.findByText('Account is suspended')).toBeInTheDocument()
  })

  it('renders no button and loads nothing without VITE_GOOGLE_CLIENT_ID', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    mockApi(() => json(200, {}))
    openAt('/login')
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByTestId('google-signin')).toBeNull()
    expect(inits).toHaveLength(0)
    expect(renderButton).not.toHaveBeenCalled()
  })
})

describe('Settings > Security: sign-in methods', () => {
  const renderSecurity = () =>
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><SecuritySettings /></MemoryRouter></QueryClientProvider>)

  it('shows Google not connected', async () => {
    mockApi(() => json(200, {}), { ...USER, sign_in_methods: ['password'], has_password: true })
    renderSecurity()
    expect(await screen.findByTestId('google-state')).toHaveTextContent('Not connected')
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })

  it('shows Google connected with Disconnect enabled when there is a password', async () => {
    mockApi(() => json(200, {}), { ...USER, sign_in_methods: ['password', 'google'], has_password: true })
    renderSecurity()
    expect(await screen.findByTestId('google-state')).toHaveTextContent('Connected')
    const btn = screen.getByRole('button', { name: 'Disconnect' })
    expect(btn).toBeEnabled()
    await userEvent.click(btn)
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/auth/me/identities/google'), expect.objectContaining({ method: 'DELETE' })))
  })

  it('disables Disconnect without a password and links to the forgot-password flow', async () => {
    mockApi(() => json(200, {}), { ...USER, sign_in_methods: ['google'], has_password: false })
    renderSecurity()
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeDisabled()
    expect(screen.getByText(/Set a password first/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /forgot-password/ })).toHaveAttribute('href', '/forgot-password')
  })
})
