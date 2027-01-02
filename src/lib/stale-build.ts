const KEY = 'granthan-reloaded-for-build'
const AGAIN_AFTER_MS = 60_000

/**
 * After a deployment the page code that is still open asks for files that no longer exist. Reloading once picks up the
 * new build; the timestamp stops a reload loop when the file is missing for another reason.
 */
export function reloadOnStaleBuild(reload: () => void = () => window.location.reload()) {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0)
      if (Date.now() - last < AGAIN_AFTER_MS) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      return // without storage a loop could not be stopped: let the error screen show
    }
    event.preventDefault()
    reload()
  })
}
