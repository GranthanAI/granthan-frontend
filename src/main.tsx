import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import { App } from './app/App'
import { initSentry } from './lib/sentry'
import { reloadOnStaleBuild } from './lib/stale-build'
import '@fontsource-variable/hanken-grotesk'
import './styles/index.css'

initSentry()
reloadOnStaleBuild()

function CrashScreen() {
  return (
    <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas px-6 text-center text-ink">
      <h1 className="text-2xl font-semibold">Something went wrong on our side.</h1>
      <p className="max-w-sm text-sm text-ink-2">Please try again. If it keeps happening, contact support.</p>
      <button onClick={() => window.location.reload()} className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-canvas">
        Reload
      </button>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<CrashScreen />}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
)
