/**
 * Frontend error reporting. Off unless VITE_SENTRY_DSN is set. Privacy rules (enforced here, tested in sentry.test.ts):
 * no default PII, no session replay, no request/response bodies, no console breadcrumbs, no emails or bearer tokens,
 * and URLs reduced to a route pattern so share and invitation tokens never leave the browser.
 */
import * as Sentry from '@sentry/react'
import type { Breadcrumb, ErrorEvent } from '@sentry/react'

type TransactionEvent = Parameters<NonNullable<NonNullable<Parameters<typeof Sentry.init>[0]>['beforeSendTransaction']>>[0]

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*)?/g
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Replaces emails, bearer tokens and JWTs inside any text. */
export const scrubText = (s: string): string =>
  s.replace(BEARER_RE, 'Bearer [token]').replace(JWT_RE, '[token]').replace(EMAIL_RE, '[email]')

const looksSensitive = (s: string) => scrubText(s) !== s

/** The segment after these holds a secret token or an id. */
const TOKEN_ROUTES: Record<string, string> = { s: ':token', join: ':token', c: ':id' }

/**
 * Reduces a URL or path to its route pattern: no origin, query or hash; /s/<t> -> /s/:token, /join/<t> -> /join/:token,
 * /c/<id> -> /c/:id; any uuid or long opaque segment (API paths such as /shares/public/<t>) -> :id.
 */
export function routePattern(url: string): string {
  let path: string
  try {
    path = new URL(url, 'http://x.invalid').pathname
  } catch {
    path = url.split(/[?#]/)[0] ?? ''
  }
  const parts = path.split('/')
  return parts
    .map((seg, i) => {
      if (!seg) return seg
      if (i === 2 && parts[1] && Object.hasOwn(TOKEN_ROUTES, parts[1])) return TOKEN_ROUTES[parts[1]]!
      if (UUID_RE.test(seg) || /^\d{4,}$/.test(seg) || (seg.length >= 16 && /^[A-Za-z0-9_~-]+$/.test(seg))) return ':id'
      return seg
    })
    .join('/')
}

const urlish = (v: unknown): v is string => typeof v === 'string' && /^(https?:)?\/\/|^\//.test(v)

/** beforeSend: keeps the stack and message, drops everything that can carry user content. */
export function scrubEvent<T extends ErrorEvent | TransactionEvent>(event: T): T {
  const e = event as T & Record<string, unknown>
  if (e.request) {
    const url = e.request.url
    e.request = url ? { url: routePattern(url), method: e.request.method } : {}
  }
  delete e.user
  delete e.server_name
  if (typeof e.message === 'string') e.message = scrubText(e.message)
  if (typeof e.transaction === 'string') e.transaction = routePattern(e.transaction)
  const ex = (e as ErrorEvent).exception?.values
  if (ex) for (const v of ex) if (v.value) v.value = scrubText(v.value)
  if (e.breadcrumbs) {
    e.breadcrumbs = (e.breadcrumbs as Breadcrumb[]).map(scrubBreadcrumb).filter((b): b is Breadcrumb => !!b)
  }
  if (e.tags && typeof e.tags === 'object') {
    const tags = e.tags as Record<string, unknown>
    for (const [k, v] of Object.entries(tags)) if (typeof v === 'string') tags[k] = urlish(v) ? routePattern(v) : scrubText(v)
  }
  const spans = (e as TransactionEvent).spans
  if (spans)
    for (const s of spans) {
      if (s.description) {
        const words = s.description.split(' ')
        const last = words.pop() ?? ''
        s.description = scrubText([...words, urlish(last) ? routePattern(last) : last].join(' '))
      }
      s.data = {}
    }
  return event
}

/** beforeBreadcrumb: no console output, no bodies, URLs as patterns, nothing that looks like an email or a bearer token. */
export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null
  const out: Breadcrumb = { ...b }
  const d = (b.data ?? {}) as Record<string, unknown>
  if (b.category === 'fetch' || b.category === 'xhr' || b.category === 'api') {
    out.data = {}
    for (const k of ['method', 'status_code', 'status', 'correlation_id', 'route'] as const) if (d[k] !== undefined) out.data[k] = d[k]
    if (typeof d.url === 'string') out.data.url = routePattern(d.url)
  } else if (b.category === 'navigation') {
    out.data = {}
    if (typeof d.from === 'string') out.data.from = routePattern(d.from)
    if (typeof d.to === 'string') out.data.to = routePattern(d.to)
  } else if (b.data) {
    out.data = Object.fromEntries(
      Object.entries(d).filter(([k, v]) => !/body|payload|request|response|headers|cookie/i.test(k) && !(typeof v === 'string' && looksSensitive(v))),
    )
  }
  if (typeof out.message === 'string') {
    if (looksSensitive(out.message)) return null
    if (urlish(out.message)) out.message = routePattern(out.message)
  }
  return out
}

/** Initialises Sentry only when a DSN is set. Returns whether it did. */
export function initSentry(env: Record<string, string | undefined> = import.meta.env as Record<string, string | undefined>): boolean {
  const dsn = (env.VITE_SENTRY_DSN ?? '').trim()
  if (!dsn) return false
  Sentry.init({
    dsn,
    environment: env.VITE_SENTRY_ENVIRONMENT || env.MODE || 'production',
    release: env.VITE_RELEASE || undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0.05,
    // No trace headers on our own API calls: the gateway CORS list does not allow them.
    tracePropagationTargets: [],
    integrations: [Sentry.browserTracingIntegration()],
    beforeSend: (e) => scrubEvent(e),
    beforeSendTransaction: (e) => scrubEvent(e),
    beforeBreadcrumb: (b) => scrubBreadcrumb(b),
  })
  return true
}

/** A 5xx response as a breadcrumb: method, route pattern, status, correlation id. Never a body. */
export function reportServerResponse(method: string, url: string, status: number, correlationId: string | null): void {
  const route = routePattern(url)
  Sentry.addBreadcrumb({
    category: 'api',
    level: 'error',
    message: `${method} ${route} ${status}`,
    data: { method, route, status, ...(correlationId ? { correlation_id: correlationId } : {}) },
  })
}
