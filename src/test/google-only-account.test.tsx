import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, cleanup, within, act } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { routes } from '@/app/router'
import { DeleteAccount } from '@/pages/SettingsPage'
import { useAuthStore } from '@/stores/auth.store'
import type { User } from '@/types/api'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const USER = { id: 'u1', email: 'g@example.com', full_name: 'G', is_email_verified: true, status: 'ACTIVE' }
const MSG = "Couldn't confirm it's you."

type Call = { method: string; path: string; body: unknown }
let calls: Call[] = []
function mockApi(me: object, handler?: (c: Call) => Response | undefined) {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const c: Call = {
      method: init?.method ?? 'GET',
      path: new URL(input).pathname.replace('/api/v1', ''),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
    }
    calls.push(c)
    const r = handler?.(c)
    if (r) return r
    if (c.path === '/auth/me' && c.method === 'GET') return json(200, me)
    if (c.path === '/auth/forgot-password') return json(200, { message: 'sent' })
    if (c.path === '/auth/refresh') return json(200, { access_token: 'tok2', token_type: 'bearer' })
    return json(404, { detail: 'nope' })
  }))
}
const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
function openAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={qc()}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}
const signIn = () => useAuthStore.getState().setSession('tok', { ...USER } as unknown as User)

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); useAuthStore.getState().setAnonymous() })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('forgot-password while signed in', () => {
  it('renders (no bounce) with the email prefilled and locked, and the set-password line', async () => {
    signIn()
    mockApi({ ...USER, has_password: false })
    const router = openAt('/forgot-password')
    const email = await screen.findByLabelText('Email')
    expect(router.state.location.pathname).toBe('/forgot-password')
    expect(email).toHaveValue('g@example.com')
    expect(email).toHaveAttribute('readonly')
    expect(screen.getByText("We'll email you a link to set your password.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await waitFor(() => expect(calls.find((c) => c.path === '/auth/forgot-password')?.body).toEqual({ email: 'g@example.com' }))
  })

  it('signed out it is still the normal editable form', async () => {
    mockApi(USER)
    openAt('/forgot-password')
    const email = await screen.findByLabelText('Email')
    expect(email).not.toHaveAttribute('readonly')
    expect(email).toHaveValue('')
  })

  it('/reset-password is reachable signed in too', async () => {
    signIn()
    mockApi(USER)
    const router = openAt('/reset-password?token=abc')
    expect(await screen.findByLabelText('New password')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/reset-password')
  })

  it('the Security page link lands on the form', async () => {
    signIn()
    mockApi({ ...USER, sign_in_methods: ['google'], has_password: false })
    const router = openAt('/settings/security')
    await userEvent.click(await screen.findByRole('link', { name: /forgot-password/ }))
    expect(await screen.findByText("We'll email you a link to set your password.")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/forgot-password')
  })
})

describe('delete account dialog', () => {
  function renderDialog() {
    signIn()
    const router = createMemoryRouter([
      { path: '/', element: <DeleteAccount /> },
      { path: '/login', element: <p>login page</p> },
    ])
    render(<QueryClientProvider client={qc()}><RouterProvider router={router} /></QueryClientProvider>)
  }
  const open = async () => {
    await waitFor(() => expect(calls.some((c) => c.path === '/auth/me')).toBe(true))
    await new Promise((r) => setTimeout(r, 30))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }))
    return screen.findByRole('dialog', { name: /delete your account/i })
  }
  const noContent = () => new Response(null, { status: 204 })

  it('password account: unchanged (password field, no code UI)', async () => {
    mockApi({ ...USER, has_password: true }, (c) => (c.method === 'DELETE' ? noContent() : undefined))
    renderDialog()
    const d = await open()
    expect(within(d).queryByRole('button', { name: 'Send me a code' })).toBeNull()
    await userEvent.type(within(d).getByLabelText('Confirm with your password'), 'Correct-Horse-9!')
    await userEvent.click(within(d).getByRole('button', { name: 'Delete my account' }))
    expect(await screen.findByText('login page')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({ password: 'Correct-Horse-9!' })
  })

  it('no password: send a code, 60 s resend wait, then delete with {code}', async () => {
    mockApi({ ...USER, has_password: false }, (c) =>
      c.path === '/auth/me/delete-code' || c.method === 'DELETE' ? noContent() : undefined)
    renderDialog()
    const d = await open()
    expect(within(d).queryByLabelText('Confirm with your password')).toBeNull()
    expect(within(d).getByRole('button', { name: 'Delete my account' })).toBeDisabled()
    await userEvent.click(within(d).getByRole('button', { name: 'Send me a code' }))
    const field = await within(d).findByLabelText('6-digit code')
    expect(calls.filter((c) => c.path === '/auth/me/delete-code')).toHaveLength(1)
    expect(within(d).getByRole('button', { name: /Resend code in 60s/ })).toBeDisabled()
    await userEvent.type(field, '12345')
    expect(within(d).getByRole('button', { name: 'Delete my account' })).toBeDisabled()
    await userEvent.type(field, '6')
    await userEvent.click(within(d).getByRole('button', { name: 'Delete my account' }))
    expect(await screen.findByText('login page')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({ code: '123456' })
  })

  it('the resend button re-enables after 60 s and sends another code', async () => {
    mockApi({ ...USER, has_password: false }, (c) => (c.path === '/auth/me/delete-code' ? noContent() : undefined))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderDialog()
    const d = await open()
    await userEvent.click(within(d).getByRole('button', { name: 'Send me a code' }))
    await within(d).findByLabelText('6-digit code')
    for (let i = 0; i < 61; i++) await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    const resend = within(d).getByRole('button', { name: 'Resend code' })
    expect(resend).toBeEnabled()
    await userEvent.click(resend)
    await waitFor(() => expect(calls.filter((c) => c.path === '/auth/me/delete-code')).toHaveLength(2))
  })

  it('a 401 shows the same message and keeps the user signed in', async () => {
    mockApi({ ...USER, has_password: false }, (c) => {
      if (c.path === '/auth/me/delete-code') return noContent()
      if (c.method === 'DELETE') return json(401, { detail: MSG })
    })
    renderDialog()
    const d = await open()
    await userEvent.click(within(d).getByRole('button', { name: 'Send me a code' }))
    await userEvent.type(await within(d).findByLabelText('6-digit code'), '000000')
    await userEvent.click(within(d).getByRole('button', { name: 'Delete my account' }))
    expect(await within(d).findByText(MSG)).toBeInTheDocument()
    expect(useAuthStore.getState().status).toBe('authenticated')
  })
})
