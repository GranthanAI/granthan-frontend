/** The admin overview's numbers: what the services answer, and the sums, growth and estimates made from them. */
import { api } from '@/lib/api-client'

export interface UserAnalytics {
  today: string
  days: number
  totals: { users: number; verified: number; deleted: number }
  daily: Array<{ day: string; sign_ups: number; sign_ins: number; active_users: number }>
  monthly: Array<{ month: string; sign_ups: number; onboarded: number; sign_ins: number; active_users: number; deleted: number }>
  active: { current: number; previous: number }
  countries: Array<{ country: string | null; sign_ins: number; users: number }>
  retention: {
    returned: Array<{ day: number; users: number; returned: number }>
    stay: { users: number; average_days: number | null; median_days: number | null }
    cohorts: Array<{ month: string; size: number; active: number[] }>
  }
}

export interface MoneyRow { gross_paise: number; refunds_paise: number; fees_paise: number; payments: number; payers: number; cost_micro_inr: number; answers: number }
export interface MoneyAnalytics {
  today: string
  days: number
  totals: { gross_paise: number; refunds_paise: number; payments: number; paying_accounts: number; simulated_paise: number }
  daily: Array<MoneyRow & { day: string }>
  weekly: Array<MoneyRow & { week: string }>
  monthly: Array<MoneyRow & { month: string }>
  ai_by_provider: Array<{ key: string; cost_micro_inr: number; events: number }>
  ai_by_model: Array<{ key: string; cost_micro_inr: number; events: number; tokens: number }>
  by_purpose: Array<{ key: string; gross_paise: number; payments: number }>
  subscriptions: Array<{ plan: string; subscriptions: number; seats: number; monthly_paise: number }>
}

export interface RequestErrors {
  days: number
  counted_since: string | null
  daily: Array<{ day: string; requests: number; server_errors: number; client_errors: number }>
  errors: Array<{ status: number; method: string; area: string; count: number; last_seen: string | null }>
}

export interface FileFailures {
  daily: Array<{ day: string; uploads: number; failed: number }>
  reasons: Array<{ code: string; count: number; last_seen: string }>
}

export interface AnswerFailures {
  answers_known: boolean
  daily: Array<{ day: string; answer: number; animation: number; export: number }>
  reasons: Array<{ area: string; code: string; count: number; last_day: string }>
}

const get = <T,>(path: string) => (days: number, signal?: AbortSignal) => api.get<T>(path, { query: { days }, signal })
export const analyticsApi = {
  users: get<UserAnalytics>('/auth/admin/analytics'),
  money: get<MoneyAnalytics>('/billing/admin/analytics'),
  requests: get<RequestErrors>('/admin/errors'),
  files: get<FileFailures>('/files/admin/failures'),
  answers: get<AnswerFailures>('/feedback/admin/failures'),
}

export interface Change { current: number; previous: number }

/** `daily` holds two periods of equal length, oldest first: the sum of the later one and of the one before. */
export function compare<T>(daily: T[], value: (row: T) => number): Change {
  const half = Math.floor(daily.length / 2)
  const sum = (rows: T[]) => rows.reduce((s, r) => s + value(r), 0)
  return { previous: sum(daily.slice(0, half)), current: sum(daily.slice(half)) }
}

export const latest = <T,>(daily: T[]): T[] => daily.slice(Math.floor(daily.length / 2))

/** Growth as a fraction (0.25 = 25% up). Null when there is nothing to compare with: growth from zero has no percentage. */
export function growth({ current, previous }: Change): number | null {
  return previous > 0 ? (current - previous) / previous : null
}

export const MIN_MONTHS = 3
const MAX_MONTHS = 6

/**
 * An estimate for next month: a straight line through the last full months (3 to 6 of them), read two steps ahead, because the
 * month in progress is not complete and is left out. Months before the first activity do not count, and neither does the
 * month it began in (it was not a full one). Null when fewer than 3 full months are left. Never below zero.
 */
export function estimateNextMonth(monthly: number[]): { value: number; months: number } | null {
  const full = monthly.slice(0, -1)
  const first = full.findIndex((v) => v !== 0)
  if (first < 0) return null
  const y = full.slice(first + 1).slice(-MAX_MONTHS)
  const n = y.length
  if (n < MIN_MONTHS) return null
  const meanX = (n - 1) / 2
  const meanY = y.reduce((s, v) => s + v, 0) / n
  const slope = y.reduce((s, v, i) => s + (i - meanX) * (v - meanY), 0) / y.reduce((s, _, i) => s + (i - meanX) ** 2, 0)
  return { value: Math.max(0, Math.round(meanY + slope * (n + 1 - meanX))), months: n }
}

/** "2026-12-01" and one month on: "2027-01-01". */
export function nextMonth(iso: string): string {
  const [y = 0, m = 1] = iso.split('-').map(Number)
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
}

// Calendar dates, not moments: read and shown in UTC so no time zone can move them to the day before.
const dateFormat = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o })
  return (iso: string) => f.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
}
export const shortDay = dateFormat({ day: 'numeric', month: 'short' })
export const shortMonth = dateFormat({ month: 'short', year: '2-digit' })

const int = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
export const count = (n: number) => int.format(n)
export const shortCount = (n: number) => (Math.abs(n) < 10_000 ? int.format(n) : compact.format(n))
/** Whole rupees, for totals and axes: paise are noise here. */
export const rupees = (paise: number) => `${paise < 0 ? '-' : ''}₹${int.format(Math.abs(paise) / 100)}`
export const shortRupees = (paise: number) => `${paise < 0 ? '-' : ''}₹${shortCount(Math.abs(paise) / 100)}`
export const percent = (fraction: number) => `${(fraction * 100).toFixed(Math.abs(fraction) < 0.1 && fraction !== 0 ? 1 : 0)}%`

/** Small amounts keep their paise: "₹0.18". */
export const fineRupees = (paise: number) => (paise !== 0 && Math.abs(paise) < 10_000 ? `${paise < 0 ? '-' : ''}₹${(Math.abs(paise) / 100).toFixed(2)}` : rupees(paise))

/** Usage is priced in millionths of a rupee. */
export const paiseOfMicro = (micro: number) => micro / 10_000
/** What customers paid, less refunds. */
export const net = (r: { gross_paise: number; refunds_paise: number }) => r.gross_paise - r.refunds_paise
/** What is left of that after the AI providers and the payment gateway. */
export const leftOver = (r: MoneyRow) => net(r) - paiseOfMicro(r.cost_micro_inr) - r.fees_paise

const regions = new Intl.DisplayNames(['en'], { type: 'region' })
export function countryName(code: string | null): string {
  if (!code) return 'Not recorded'
  try {
    return regions.of(code) ?? code
  } catch {
    return code
  }
}

const STATUS: Record<number, string> = {
  400: 'Bad request', 401: 'Not signed in, or the sign-in expired', 402: 'Payment needed', 403: 'Not allowed', 404: 'Not found',
  405: 'Method not allowed', 409: 'Conflict', 410: 'Gone', 413: 'Too large', 415: 'Unsupported file type', 422: 'Invalid input',
  423: 'Locked', 429: 'Too many requests', 499: 'The visitor left before the answer', 500: 'The service crashed', 501: 'Not available', 502: 'Bad answer from the service',
  503: 'The service was unreachable', 504: 'The service took too long',
}
export const statusText = (status: number) => STATUS[status] ?? (status >= 500 ? 'Server error' : 'Refused')

/** "DOCUMENT_TIMEOUT" and "export_error" read as "Document timeout" and "Export error". */
export function codeText(code: string): string {
  const s = code.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ').trim().toLowerCase()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Unknown'
}
