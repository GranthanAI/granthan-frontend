import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Alert, Button, Skeleton } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/overlays'
import { SettingsSection } from '@/components/settings/controls'
import { errorMessage } from '@/lib/errors'
import { formatIstDate } from '@/lib/format'
import { useAuthStore } from '@/stores/auth.store'
import type { ConnectorApp } from '@/types/connectors'
import { AppGlyph } from './AppGlyph'
import { useConnect, useConnections, useConnectorApps, useDisconnect, useReconnect } from './hooks'
import { connectorMessage, errorCode } from './messages'

type Landing = { kind: 'connected'; appId: string } | { kind: 'error'; code: string }
type Failure = { code: string; text: string }

const isHttps = (u: string | null | undefined): u is string => !!u && /^https:\/\//i.test(u)

/** Settings → Connectors: connect, reconnect and disconnect the apps the assistant may act in. */
export function ConnectorsSettings() {
  const apps = useConnectorApps()
  const conns = useConnections()
  const connect = useConnect()
  const reconnect = useReconnect()
  const disconnect = useDisconnect()
  const location = useLocation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [landing, setLanding] = useState<Landing | null>(() => {
    const p = new URLSearchParams(location.search)
    const error = p.get('error')
    const connected = p.get('connected')
    if (error && error !== 'USER_DELETED') return { kind: 'error', code: error }
    return !error && connected ? { kind: 'connected', appId: connected } : null
  })
  const [failure, setFailure] = useState<Failure | null>(null)
  const [confirm, setConfirm] = useState<ConnectorApp | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const read = useRef(false)

  const signOutDeleted = () => {
    useAuthStore.getState().endSession('Your account has been deleted.')
    qc.clear()
    navigate('/login', { replace: true, state: { notice: 'Your account has been deleted.' } })
  }

  // Land once: the notice is read from the query on first render, then the query is dropped so a refresh does not repeat it.
  useEffect(() => {
    if (read.current) return
    const p = new URLSearchParams(location.search)
    if (!p.get('connected') && !p.get('error')) return
    read.current = true
    if (p.get('error') === 'USER_DELETED') return signOutDeleted()
    navigate(location.pathname, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search])

  const data = apps.data
  const nameOf = (id: string) => data?.apps.find((a) => a.app_id === id)?.name
  const allowed = data?.connections_allowed
  const lastUsed = (appId: string) => formatIstDate(conns.data?.connections.find((c) => c.app_id === appId)?.last_used_at)

  const fail = (e: unknown, appName?: string) => {
    const code = errorCode(e)
    if (code === 'USER_DELETED') return signOutDeleted()
    setFailure({ code, text: code === 'UNKNOWN' ? errorMessage(e) : connectorMessage(code, { appName, allowed }) })
  }

  const go = async (a: ConnectorApp, kind: 'connect' | 'reconnect') => {
    setFailure(null)
    setLanding(null)
    setBusyId(a.app_id)
    try {
      const res = kind === 'connect' ? await connect.mutateAsync(a.app_id) : await reconnect.mutateAsync(a.connection_id ?? '')
      window.location.assign(res.authorize_url)
    } catch (e) {
      fail(e, a.name)
      setBusyId(null)
    }
  }

  const doDisconnect = async () => {
    if (!confirm?.connection_id) return
    setFailure(null)
    try {
      await disconnect.mutateAsync(confirm.connection_id)
      setConfirm(null)
    } catch (e) {
      const app = confirm
      setConfirm(null)
      fail(e, app.name)
    }
  }

  const landingText =
    landing?.kind === 'connected'
      ? `${nameOf(landing.appId) ?? 'App'} connected.`
      : landing
        ? connectorMessage(landing.code, { allowed })
        : null
  const landingCode = landing?.kind === 'error' ? landing.code : ''
  const plans = <Link className="underline" to="/settings/billing">See plans</Link>

  return (
    <SettingsSection
      title="Connectors"
      description="Let the assistant work in your other apps. It always asks before it creates or changes anything."
      actions={
        data && data.limits_known && typeof data.connections_allowed === 'number' ? (
          <p className="text-sm text-ink-2" data-testid="connector-count">{data.connections_used} of {data.connections_allowed} apps connected</p>
        ) : undefined
      }
    >
      {landingText && (
        <Alert tone={landing?.kind === 'connected' ? 'success' : 'warn'} action={<Button size="sm" variant="ghost" onClick={() => setLanding(null)}>Dismiss</Button>}>
          {landingText} {landingCode === 'CONNECTOR_LIMIT' && plans}
        </Alert>
      )}
      {failure && (
        <Alert tone="error">
          {failure.text} {failure.code === 'CONNECTOR_LIMIT' && plans}
        </Alert>
      )}

      {apps.isPending && <Skeleton className="h-24 w-full" />}
      {apps.isError && (
        <Alert tone="error" action={<Button size="sm" onClick={() => void apps.refetch()}>Retry</Button>}>
          Could not load your connectors. {errorMessage(apps.error)}
        </Alert>
      )}
      {data && data.apps.length === 0 && <p className="text-sm text-ink-3">No apps are available yet.</p>}
      {data && (
        <ul className="space-y-3">
          {data.apps.map((a) => (
            <li key={a.app_id} className="rounded-xl border border-line p-4" data-testid={`app-${a.app_id}`}>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2"><AppGlyph icon={a.icon} /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold">{a.name}</h3>
                  <p className="text-sm text-ink-2">{a.description}</p>
                  {a.status === 'active' && (
                    <p className="mt-1 text-xs text-ink-3">
                      {a.account_label ? `Connected as ${a.account_label}` : 'Connected'}
                      {lastUsed(a.app_id) && ` · Last used ${lastUsed(a.app_id)}`}
                    </p>
                  )}
                  {a.status === 'needs_reauth' && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-warn"><AlertTriangle className="size-3.5" aria-hidden />Access to {a.name} needs to be renewed.</p>
                  )}
                </div>
                <div className="shrink-0">
                  {a.status === 'not_connected' && a.enabled && (
                    <Button size="sm" variant="primary" loading={busyId === a.app_id} disabled={busyId !== null} onClick={() => void go(a, 'connect')} aria-label={`Connect ${a.name}`}>Connect</Button>
                  )}
                  {a.status === 'not_connected' && !a.enabled && <span className="text-xs text-ink-3">Not available yet</span>}
                  {a.status === 'active' && <Button size="sm" onClick={() => setConfirm(a)} aria-label={`Disconnect ${a.name}`}>Disconnect</Button>}
                  {a.status === 'needs_reauth' && (
                    <Button size="sm" variant="primary" loading={busyId === a.app_id} disabled={busyId !== null} onClick={() => void go(a, 'reconnect')} aria-label={`Reconnect ${a.name}`}>Reconnect</Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={!!confirm}
        onClose={() => !disconnect.isPending && setConfirm(null)}
        title={`Disconnect ${confirm?.name ?? ''}?`}
        description="The assistant will no longer be able to use this app for you."
        footer={
          <>
            <Button onClick={() => setConfirm(null)} disabled={disconnect.isPending}>Cancel</Button>
            <Button variant="danger" loading={disconnect.isPending} onClick={() => void doDisconnect()}>Disconnect</Button>
          </>
        }
      >
        {confirm && !confirm.revoke_at_app && (
          <p className="text-sm text-ink-2">
            To remove access completely, also remove GranthanAI in {confirm.name}&apos;s settings
            {isHttps(confirm.manage_url) && (
              <>
                {' '}(<a className="underline" href={confirm.manage_url} target="_blank" rel="noopener noreferrer">open {confirm.name} settings</a>)
              </>
            )}
            .
          </p>
        )}
      </Dialog>
    </SettingsSection>
  )
}
