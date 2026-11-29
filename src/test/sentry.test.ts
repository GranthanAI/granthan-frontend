import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as Sentry from '@sentry/react'
import { initSentry, reportServerResponse, routePattern, scrubBreadcrumb, scrubEvent, scrubText } from '@/lib/sentry'

vi.mock('@sentry/react', async (orig) => {
  const real = await orig<typeof import('@sentry/react')>()
  return { ...real, init: vi.fn(), addBreadcrumb: vi.fn(), browserTracingIntegration: vi.fn(() => ({ name: 'BrowserTracing' })) }
})

beforeEach(() => vi.clearAllMocks())

describe('initSentry', () => {
  it('does nothing without a DSN', () => {
    expect(initSentry({})).toBe(false)
    expect(initSentry({ VITE_SENTRY_DSN: '  ' })).toBe(false)
    expect(Sentry.init).not.toHaveBeenCalled()
  })

  it('initialises with the privacy settings when a DSN is set', () => {
    expect(initSentry({ VITE_SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1', VITE_SENTRY_ENVIRONMENT: 'staging', VITE_RELEASE: 'abc1234' })).toBe(true)
    const cfg = vi.mocked(Sentry.init).mock.calls[0]![0]!
    expect(cfg).toMatchObject({ environment: 'staging', release: 'abc1234', sendDefaultPii: false, tracesSampleRate: 0.05 })
    expect(cfg.beforeSend).toBeTypeOf('function')
    expect(cfg.beforeBreadcrumb).toBeTypeOf('function')
    const names = (cfg.integrations as Array<{ name: string }>).map((i) => i.name)
    expect(names.join()).not.toMatch(/replay/i)
  })
})

describe('route patterns', () => {
  it('turns share and invite tokens into patterns and drops query and hash', () => {
    expect(routePattern('https://app.granthan.ai/s/AbC123secretTOKEN?x=1#h')).toBe('/s/:token')
    expect(routePattern('/s/short')).toBe('/s/:token')
    expect(routePattern('/join/inv-abc')).toBe('/join/:token')
    expect(routePattern('/c/3f2b1c2e-1111-4222-8333-444455556666')).toBe('/c/:id')
    expect(routePattern('/reset-password?token=abc')).toBe('/reset-password')
    expect(routePattern('/verify-email?email=a@b.com')).toBe('/verify-email')
    expect(routePattern('http://127.0.0.1:8080/api/v1/shares/public/Zm9vYmFyYmF6cXV4MTIzNDU2')).toBe('/api/v1/shares/public/:id')
    expect(routePattern('/pricing')).toBe('/pricing')
  })
})

describe('scrubEvent (beforeSend)', () => {
  it('strips bodies, cookies, headers, user and emails; keeps the stack', () => {
    const event = {
      message: 'failed for jane@example.com with Bearer abc.def.ghi',
      user: { email: 'jane@example.com', ip_address: '1.2.3.4' },
      transaction: '/s/SECRETTOKENVALUE1234',
      request: {
        url: 'https://app.granthan.ai/join/INVITE-TOKEN-1?x=1',
        method: 'POST',
        data: { password: 'hunter2', message: 'my private question' },
        cookies: { refresh_token: 'r' },
        headers: { Authorization: 'Bearer secret', Cookie: 'a=b' },
        query_string: 'token=abc',
      },
      exception: { values: [{ type: 'Error', value: 'bad jane@example.com', stacktrace: { frames: [{ filename: 'app.js' }] } }] },
      breadcrumbs: [
        { category: 'console', message: 'log' },
        { category: 'fetch', data: { url: 'https://api.example/s/TOKENTOKENTOKEN12?q=1', method: 'POST', status_code: 500, request_body: 'secret', response_body: 'secret' } },
        { category: 'ui.click', message: 'clicked jane@example.com' },
        { category: 'navigation', data: { from: '/s/AAAAAAAAAAAAAAAAAAAA', to: '/join/BBBBBBBBBBBBBBBBBBB' } },
      ],
    }
    const out = scrubEvent(event as never) as typeof event & { request: Record<string, unknown> }
    expect(out.request).toEqual({ url: '/join/:token', method: 'POST' })
    expect(out.user).toBeUndefined()
    expect(out.message).toBe('failed for [email] with Bearer [token]')
    expect(out.transaction).toBe('/s/:token')
    expect(out.exception.values[0]!.value).toBe('bad [email]')
    expect(out.exception.values[0]!.stacktrace).toBeDefined()
    expect(out.breadcrumbs).toHaveLength(2)
    const text = JSON.stringify(out)
    expect(text).not.toMatch(/jane@example|hunter2|private question|TOKENTOKEN|INVITE-TOKEN|secret|AAAAAAAA|BBBBBBBB/)
    expect(out.breadcrumbs[0]!.data).toEqual({ url: '/s/:token', method: 'POST', status_code: 500 })
    expect(out.breadcrumbs[1]!.data).toEqual({ from: '/s/:token', to: '/join/:token' })
  })
})

describe('scrubBreadcrumb (beforeBreadcrumb)', () => {
  it('drops console breadcrumbs and anything that looks like an email or bearer token', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'ui.input', message: 'a@b.co' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'x', message: 'Bearer abcdef123456' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'x', message: 'ok' })).toMatchObject({ message: 'ok' })
    expect(scrubBreadcrumb({ category: 'xhr', data: { url: '/s/TOKEN', request_body: 'b', response_body: 'r' } })?.data).toEqual({ url: '/s/:token' })
  })
  it('scrubText hides JWTs too', () => {
    expect(scrubText('t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig')).toBe('t [token]')
  })
})

describe('reportServerResponse (api-client)', () => {
  it('adds a breadcrumb with method, route pattern, status and correlation id and no body', () => {
    reportServerResponse('GET', '/shares/public/Zm9vYmFyYmF6cXV4MTIzNDU2?x=1', 502, 'corr-1')
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'api',
      level: 'error',
      message: 'GET /shares/public/:id 502',
      data: { method: 'GET', route: '/shares/public/:id', status: 502, correlation_id: 'corr-1' },
    })
  })
})

describe('api-client 5xx', () => {
  it('records a breadcrumb for a 502 without the body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"detail":"secret body"}', { status: 502, headers: { 'X-Correlation-ID': 'c-9' } })))
    const { api } = await import('@/lib/api-client')
    await expect(api.get('/conversations')).rejects.toBeDefined()
    await vi.waitFor(() => expect(Sentry.addBreadcrumb).toHaveBeenCalled())
    const arg = vi.mocked(Sentry.addBreadcrumb).mock.calls[0]![0]
    expect(arg.data).toEqual({ method: 'GET', route: '/conversations', status: 502, correlation_id: 'c-9' })
    expect(JSON.stringify(arg)).not.toContain('secret')
    vi.unstubAllGlobals()
  })
})
