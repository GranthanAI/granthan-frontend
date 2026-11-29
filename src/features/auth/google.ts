/** Sign in with Google: the loader, the per-attempt nonce, and the error copy. Google's own script renders the button. */
import { toApiError } from '@/lib/errors'

export const googleClientId = (): string => ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '').trim()

export const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
export const NONCE_KEY = 'google_signin_nonce'

export interface GoogleIdApi {
  initialize: (cfg: { client_id: string; nonce: string; callback: (r: { credential?: string }) => void }) => void
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } }
  }
}

let loading: Promise<void> | null = null

/** Adds Google's script tag once per page; later callers share the same promise. A failed load can be retried. */
export function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = GOOGLE_SCRIPT_SRC
      s.async = true
      s.defer = true
      s.onload = () => resolve()
      s.onerror = () => {
        s.remove()
        loading = null
        reject(new Error('Google sign-in could not load.'))
      }
      document.head.appendChild(s)
    })
  }
  return loading
}

export function newNonce(): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export const storeNonce = (n: string) => sessionStorage.setItem(NONCE_KEY, n)
export const readNonce = () => sessionStorage.getItem(NONCE_KEY)
export const clearNonce = () => sessionStorage.removeItem(NONCE_KEY)

export const GOOGLE_COPY = {
  invalid: "Google sign-in didn't work. Try again.",
  rateLimit: (seconds?: number) =>
    seconds ? `Too many sign-in attempts. Please wait ${seconds} second${seconds === 1 ? '' : 's'} and try again.` : 'Too many sign-in attempts. Please wait a minute and try again.',
}

/** 401 GOOGLE_TOKEN_INVALID and 429 get their own copy; anything else (a suspended account, say) uses the server's message like the email login. */
export function googleErrorMessage(e: unknown): string {
  const err = toApiError(e)
  if (err.kind === 'rate_limit') return GOOGLE_COPY.rateLimit(err.retryAfterSeconds)
  const code = err.code ?? (err.detail as { code?: string } | undefined)?.code
  if (err.status === 401 || code === 'GOOGLE_TOKEN_INVALID') return GOOGLE_COPY.invalid
  return err.message
}
