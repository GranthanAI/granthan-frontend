import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './config'
import { ApiError, parseErrorBody } from './errors'
import { getAccessToken, useAuthStore } from '@/stores/auth.store'
import type { TokenResponse } from '@/types/api'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Attach the bearer token and refresh once on 401. Default true. */
  auth?: boolean
  timeoutMs?: number
  /** A 401 here means a wrong secret (e.g. the password in a re-check), not an expired session: do not sign the user out. */
  sessionSurvives401?: boolean
}

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  if (!query) return url
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) qs.set(k, String(v))
  const s = qs.toString()
  return s ? `${url}?${s}` : url
}

/** Combines a caller signal with a timeout; returns the signal plus a cleanup. */
function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, ms)
  const onAbort = () => ctrl.abort()
  if (signal) {
    if (signal.aborted) ctrl.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: ctrl.signal,
    timedOut: () => timedOut,
    done: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    },
  }
}

async function doFetch(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const t = withTimeout(opts.signal, opts.timeoutMs ?? REQUEST_TIMEOUT_MS)
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
  if (opts.body !== undefined && !(opts.body instanceof FormData))
    headers['Content-Type'] = 'application/json'
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body:
        opts.body === undefined
          ? undefined
          : opts.body instanceof FormData
            ? opts.body
            : JSON.stringify(opts.body),
      credentials: 'include', // refresh_token cookie is HttpOnly on the gateway origin
      signal: t.signal,
    })
  } catch {
    if (t.timedOut()) throw new ApiError('timeout', 'The request timed out. Please try again.')
    if (opts.signal?.aborted) throw new ApiError('aborted', 'Request cancelled.')
    throw new ApiError('network', 'Cannot reach the server. Check your connection and try again.')
  } finally {
    t.done()
  }
}

async function readBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined
  const text = await res.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

let refreshing: Promise<string | null> | null = null

/** One refresh at a time across every tab: they share the cookie, and a spent one signs the user out everywhere. */
function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as { locks?: LockManager }).locks
  return locks ? (locks.request('granthan-refresh', work) as Promise<T>) : work()
}

/**
 * Exchanges the HttpOnly refresh cookie for a new access token. Refresh tokens rotate and
 * reuse is treated as theft by auth-service (all sessions are revoked), so concurrent
 * callers MUST share one in-flight request.
 *
 * Resolves to null only when the server refused the session. An outage, a rate limit or a lost connection rejects: the
 * session may be fine, so the user must not be signed out.
 */
export function refreshSession(): Promise<string | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        return await oneTabAtATime(async () => {
          const res = await doFetch('/auth/refresh', { method: 'POST', auth: false }, null)
          if (res.status === 429 || res.status >= 500) throw parseErrorBody(res.status, await readBody(res))
          if (!res.ok) return null
          const data = (await readBody(res)) as TokenResponse
          useAuthStore.getState().setSession(data.access_token)
          return data.access_token
        })
      } finally {
        setTimeout(() => {
          refreshing = null
        }, 0)
      }
    })()
  }
  return refreshing
}

/** True while the token's own expiry is in the future, so a 401 cannot be about an old token. */
function isUnexpired(token: string | null): boolean {
  try {
    const part = token?.split('.')[1]
    if (!part) return false
    const { exp } = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }
    return typeof exp === 'number' && exp * 1000 > Date.now()
  } catch {
    return false
  }
}

export async function request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const token = getAccessToken()
  let res = await doFetch(path, opts, token)
  // A refused password or code must not be sent twice: each try counts against the server's limit.
  const secretRefused = opts.sessionSurvives401 && isUnexpired(token)
  if (res.status === 401 && opts.auth !== false && !secretRefused) {
    const fresh = await refreshSession()
    if (fresh) res = await doFetch(path, opts, fresh)
    else {
      useAuthStore.getState().clear({ expired: true })
      throw new ApiError('auth', 'Your session has expired. Please sign in again.', 401)
    }
  }
  const body = await readBody(res)
  if (res.status >= 500) {
    // Loaded on demand: the Sentry SDK is large and most sessions never see a 5xx.
    const method = opts.method ?? 'GET'
    const correlationId = res.headers.get('X-Correlation-ID')
    void import('./sentry').then((m) => m.reportServerResponse(method, path, res.status, correlationId)).catch(() => {})
  }
  if (!res.ok) {
    const err = parseErrorBody(res.status, body)
    const ra = Number(res.headers.get('Retry-After'))
    if (Number.isFinite(ra) && ra > 0) err.retryAfterSeconds = ra
    if (res.status === 401 && opts.auth !== false && !opts.sessionSurvives401) useAuthStore.getState().clear({ expired: true })
    throw err
  }
  return body as T
}

/** Authenticated binary download (same refresh-once-on-401 behaviour as `request`). */
export async function requestBlob(path: string, opts: RequestOptions = {}): Promise<Blob> {
  const withAccept = { ...opts, headers: { Accept: '*/*', ...opts.headers } }
  let res = await doFetch(path, withAccept, getAccessToken())
  if (res.status === 401 && opts.auth !== false) {
    const fresh = await refreshSession()
    if (!fresh) {
      useAuthStore.getState().clear({ expired: true })
      throw new ApiError('auth', 'Your session has expired. Please sign in again.', 401)
    }
    res = await doFetch(path, withAccept, fresh)
  }
  if (!res.ok) throw parseErrorBody(res.status, await readBody(res))
  return res.blob()
}

/** Like requestBlob, but also returns the filename from Content-Disposition (null when the server sent none). */
export async function requestFile(path: string, opts: RequestOptions = {}): Promise<{ blob: Blob; filename: string | null }> {
  const withAccept = { ...opts, headers: { Accept: '*/*', ...opts.headers } }
  let res = await doFetch(path, withAccept, getAccessToken())
  if (res.status === 401 && opts.auth !== false) {
    const fresh = await refreshSession()
    if (!fresh) {
      useAuthStore.getState().clear({ expired: true })
      throw new ApiError('auth', 'Your session has expired. Please sign in again.', 401)
    }
    res = await doFetch(path, withAccept, fresh)
  }
  if (!res.ok) throw parseErrorBody(res.status, await readBody(res))
  const cd = res.headers.get('Content-Disposition') ?? ''
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
  return { blob: await res.blob(), filename: m?.[1] ? decodeURIComponent(m[1]) : null }
}

type Opts = Omit<RequestOptions, 'method' | 'body'>

export const api = {
  get: <T>(path: string, o?: Opts) => request<T>(path, { ...o, method: 'GET' }),
  post: <T>(path: string, body?: unknown, o?: Opts) => request<T>(path, { ...o, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, o?: Opts) =>
    request<T>(path, { ...o, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, o?: Opts) => request<T>(path, { ...o, method: 'PUT', body }),
  delete: <T>(path: string, o?: Opts) => request<T>(path, { ...o, method: 'DELETE' }),
}
