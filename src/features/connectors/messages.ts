import { ApiError } from '@/lib/errors'

export const errorCode = (e: unknown): string => (e instanceof ApiError && e.code ? e.code : 'UNKNOWN')

/** One message per connector error code (landing ?error= and button failures). USER_DELETED is handled by the caller (sign-out). */
export function connectorMessage(code: string, ctx: { appName?: string; allowed?: number | null } = {}): string {
  switch (code) {
    case 'OAUTH_DENIED': return 'You cancelled the connection.'
    case 'OAUTH_STATE_INVALID': return 'That sign-in link expired. Try again.'
    case 'OAUTH_EXCHANGE_FAILED': return `${ctx.appName ?? 'The app'} didn't complete the sign-in. Try again.`
    case 'CONNECTOR_LIMIT':
      return typeof ctx.allowed === 'number' ? `Your plan allows ${ctx.allowed} connected ${ctx.allowed === 1 ? 'app' : 'apps'}.` : 'You have reached your plan’s limit of connected apps.'
    case 'ALREADY_CONNECTED': return 'That app is already connected.'
    case 'RATE_LIMITED': return 'Too many attempts. Try again in a few minutes.'
    case 'APP_UNAVAILABLE': return 'Connections are unavailable right now. Try again shortly.'
    default: return `Something went wrong (${code}).`
  }
}
