import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/primitives'
import { authService } from '@/services/auth.service'
import { clearNonce, GOOGLE_COPY, googleClientId, googleErrorMessage, loadGoogleScript, newNonce, readNonce, storeNonce } from './google'

/**
 * Google's official button with "or" below it, shown only when VITE_GOOGLE_CLIENT_ID is set. `onSignedIn` runs after the
 * session is stored exactly as the email login stores it, so the caller does its normal post-login redirect.
 */
export function GoogleSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const clientId = googleClientId()
  const slot = useRef<HTMLDivElement>(null)
  const done = useRef(onSignedIn)
  const [error, setError] = useState('')
  useEffect(() => {
    done.current = onSignedIn
  })

  useEffect(() => {
    if (!clientId) return
    let live = true
    const arm = () => {
      // GIS bakes the nonce into the ID token at initialize(), so every attempt gets a fresh one.
      const nonce = newNonce()
      storeNonce(nonce)
      window.google!.accounts.id.initialize({
        client_id: clientId,
        nonce,
        callback: async ({ credential }) => {
          if (!credential) return setError(GOOGLE_COPY.invalid)
          setError('')
          const sent = readNonce() ?? nonce
          try {
            await authService.googleLogin(credential, sent)
            clearNonce()
            done.current()
          } catch (e) {
            clearNonce()
            setError(googleErrorMessage(e))
            if (live) arm()
          }
        },
      })
    }
    loadGoogleScript()
      .then(() => {
        if (!live || !slot.current || !window.google) return
        arm()
        window.google.accounts.id.renderButton(slot.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: Math.min(400, slot.current.clientWidth || 320) })
      })
      .catch(() => live && setError(GOOGLE_COPY.invalid))
    return () => {
      live = false
    }
  }, [clientId])

  if (!clientId) return null
  return (
    <div className="mb-5" data-testid="google-signin">
      {error && <Alert tone="error">{error}</Alert>}
      {/* Google draws this in an iframe; a dark color-scheme around it would paint a white box behind the button */}
      <div ref={slot} className="flex justify-center [color-scheme:light]" />
      <div className="mt-5 flex items-center gap-3 text-xs text-ink-3" aria-hidden>
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  )
}
