import type { BillingDenied } from '@/types/billing'

export type ApiErrorKind =
  | 'auth' // 401
  | 'forbidden' // 403
  | 'not_found' // 404
  | 'conflict' // 409
  | 'validation' // 400 / 422
  | 'rate_limit' // 429
  | 'server' // 5xx
  | 'network' // fetch failed / offline
  | 'timeout'
  | 'aborted'
  | 'unknown'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  /** Field-level messages keyed by field name, parsed from FastAPI 422 bodies. */
  readonly fields: Record<string, string>
  /** The structured `detail` of a 4xx response (e.g. a version conflict's current document). Never set for 5xx bodies. */
  readonly detail?: unknown
  /** RFC 9457 `errors` (billing 422s): one "field: message" string per problem. */
  problemErrors?: string[]
  /** The machine code of a problem+json body (organisation-service: SEATS_FULL, INVITE_EXPIRED, ...). */
  code?: string
  /** Seconds from a Retry-After header (429 / 503), when the server sent one. */
  retryAfterSeconds?: number

  constructor(
    kind: ApiErrorKind,
    message: string,
    status: number | null = null,
    fields: Record<string, string> = {},
    detail?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.fields = fields
    this.detail = detail
  }

  /** Typed denial when a service refused the request for billing reasons (plan 4.6); null otherwise. */
  get billingDenial(): BillingDenied | null {
    return billingDenialOf(this.detail, this.message)
  }
}

export function billingDenialOf(detail: unknown, fallbackMessage = ''): BillingDenied | null {
  if (!detail || typeof detail !== 'object') return null
  const d = detail as Record<string, unknown>
  if (d.code !== 'billing_denied' || typeof d.reason !== 'string') return null
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  return {
    reason: d.reason,
    message_key: str(d.message_key) ?? '',
    message: str(d.message) ?? fallbackMessage,
    resets_at: str(d.resets_at),
    upgrade_to: str(d.upgrade_to) ?? null,
    limit: str(d.limit),
    model: str(d.model),
  }
}

export function kindFromStatus(status: number): ApiErrorKind {
  if (status === 401) return 'auth'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'conflict'
  if (status === 400 || status === 422) return 'validation'
  if (status === 429) return 'rate_limit'
  if (status >= 500) return 'server'
  return 'unknown'
}

function defaultMessage(kind: ApiErrorKind): string {
  switch (kind) {
    case 'auth':
      return 'Your session has expired. Please sign in again.'
    case 'forbidden':
      return "You don't have access to this resource."
    case 'not_found':
      return 'We could not find what you were looking for.'
    case 'rate_limit':
      return 'Too many requests. Please wait a moment and try again.'
    case 'validation':
      return 'Some of the information provided is invalid.'
    case 'conflict':
      return 'This was changed elsewhere. Reload and try again.'
    default:
      return 'Request failed.'
  }
}

/**
 * Parses the three error shapes in use:
 *  - FastAPI `{detail: string}`
 *  - FastAPI 422 `{detail: [{loc, msg}]}`
 *  - File Service `{error_code, message, request_id}`
 * Server (5xx) bodies are never shown to users; they get a generic message.
 */
export function parseErrorBody(status: number, body: unknown): ApiError {
  const kind = kindFromStatus(status)
  if (kind === 'server') {
    // A 503 from a service's billing guard is a typed denial (billing_unavailable): keep it for the notice.
    const denied = body && typeof body === 'object' ? (body as Record<string, unknown>).detail : undefined
    if (status === 503 && billingDenialOf(denied)) {
      const d = billingDenialOf(denied)!
      return new ApiError(kind, d.message || 'Billing is temporarily unavailable. Please try again shortly.', status, {}, denied)
    }
    const err = new ApiError(
      kind,
      status === 503
        ? 'A required service is temporarily unavailable. Please try again shortly.'
        : 'Something went wrong on our side. Please try again.',
      status,
    )
    // The machine code of a problem+json body is still useful for 5xx (connector-service: APP_UNAVAILABLE).
    const c5 = body && typeof body === 'object' ? (body as Record<string, unknown>).code : undefined
    if (typeof c5 === 'string') err.code = c5
    return err
  }
  let message = ''
  const fields: Record<string, string> = {}
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>
    if (typeof b.detail === 'string') message = b.detail
    else if (b.detail && typeof b.detail === 'object' && !Array.isArray(b.detail)) {
      const m = (b.detail as Record<string, unknown>).message
      if (typeof m === 'string') message = m
    }
    else if (Array.isArray(b.detail)) {
      for (const d of b.detail as Array<{ loc?: unknown[]; msg?: string }>) {
        const field = Array.isArray(d.loc) ? String(d.loc[d.loc.length - 1]) : ''
        const msg = (d.msg ?? '').replace(/^Value error, /, '')
        if (field && msg && !(field in fields)) fields[field] = msg
        if (!message && msg) message = msg
      }
    } else if (typeof b.message === 'string') message = b.message
  }
  if (!message) message = defaultMessage(kind)
  const detail = body && typeof body === 'object' ? (body as Record<string, unknown>).detail : undefined
  const out = new ApiError(kind, message, status, fields, detail && typeof detail === 'object' ? detail : undefined)
  const rawCode = body && typeof body === 'object' ? (body as Record<string, unknown>).code : undefined
  if (typeof rawCode === 'string') out.code = rawCode
  const problems = body && typeof body === 'object' ? (body as Record<string, unknown>).errors : undefined
  if (Array.isArray(problems)) out.problemErrors = problems.filter((x): x is string => typeof x === 'string')
  return out
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e
  if (e instanceof DOMException && e.name === 'AbortError')
    return new ApiError('aborted', 'Request cancelled.')
  return new ApiError('unknown', e instanceof Error ? e.message : 'Unexpected error.')
}

export const errorMessage = (e: unknown) => toApiError(e).message
