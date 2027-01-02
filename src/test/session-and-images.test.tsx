import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Markdown from '@/components/chat/Markdown'
import { request, refreshSession } from '@/lib/api-client'
import { reloadOnStaleBuild } from '@/lib/stale-build'
import { openConversationStream } from '@/lib/streaming'
import { useAuthStore } from '@/stores/auth.store'

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`
const nextTick = () => new Promise((r) => setTimeout(r, 0)) // the shared refresh is released on the next tick

describe('images in an answer', () => {
  it('does not load a remote image; it becomes a link', () => {
    const { container } = render(<Markdown content={'![chart](https://evil.example/p.png?q=secret)'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('link', { name: 'Image: chart' })).toHaveAttribute('href', 'https://evil.example/p.png?q=secret')
  })

  it.each(['//evil.example/p.png', 'http://evil.example/p.png'])('treats %s as remote', (src) => {
    const { container } = render(<Markdown content={`![](${src})`} />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('still shows an image from this site', () => {
    const { container } = render(<Markdown content={'![logo](/logo.png)'} />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/logo.png')
  })
})

describe('session refresh', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    useAuthStore.getState().setSession(jwt(0))
  })
  afterEach(async () => {
    await nextTick()
    vi.unstubAllGlobals()
  })

  it.each([503, 429])('a %i from refresh is not "session expired"', async (status) => {
    fetchMock.mockResolvedValueOnce(json(401)).mockResolvedValueOnce(json(status))
    await expect(request('/x')).rejects.toMatchObject({ status })
    expect(useAuthStore.getState().accessToken).not.toBeNull()
  })

  it('a 401 from refresh still signs the user out', async () => {
    fetchMock.mockResolvedValueOnce(json(401)).mockResolvedValueOnce(json(401))
    await expect(request('/x')).rejects.toMatchObject({ kind: 'auth' })
    expect(useAuthStore.getState().accessToken).toBeNull()
  })

  it('takes the lock shared by all tabs before spending the cookie', async () => {
    const order: string[] = []
    vi.stubGlobal('navigator', {
      locks: { request: async (name: string, work: () => Promise<unknown>) => (order.push(name), work()) },
    })
    fetchMock.mockImplementation(async () => (order.push('fetch'), json(200, { access_token: 'new' })))
    await expect(refreshSession()).resolves.toBe('new')
    expect(order).toEqual(['granthan-refresh', 'fetch'])
  })

  it('sends a refused password once when the session itself is fine', async () => {
    useAuthStore.getState().setSession(jwt(Date.now() / 1000 + 600))
    fetchMock.mockResolvedValue(json(401))
    await expect(request('/auth/me', { method: 'DELETE', sessionSurvives401: true })).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refreshes an expired token before judging the password', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401))
      .mockResolvedValueOnce(json(200, { access_token: 'new' }))
      .mockResolvedValueOnce(json(200, { ok: true }))
    await expect(request('/auth/me', { method: 'DELETE', sessionSurvives401: true })).resolves.toEqual({ ok: true })
  })
})

describe('a slow stream', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps the first chunk when it arrives after the wait', async () => {
    vi.useFakeTimers()
    let feed!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (feed = c) })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, body }))
    const seen: unknown[] = []
    const opening = openConversationStream('c', { onEvent: (e) => seen.push(e) })
    await vi.advanceTimersByTimeAsync(5001)
    const stream = await opening
    feed.enqueue(new TextEncoder().encode('data: {"n":1}\n\n'))
    feed.enqueue(new TextEncoder().encode('data: {"n":2}\n\n'))
    feed.close()
    await stream.closed
    expect(seen).toEqual([{ n: 1 }, { n: 2 }])
  })
})

describe('a page left open across a deployment', () => {
  it('reloads once, not in a loop', () => {
    sessionStorage.clear()
    const reload = vi.fn()
    reloadOnStaleBuild(reload)
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
