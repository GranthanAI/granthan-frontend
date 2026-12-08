import { api } from '@/lib/api-client'
import { connectorsEnabled } from '@/lib/config'
import { ApiError } from '@/lib/errors'
import { uuid } from '@/lib/utils'
import type { ConnectorAction, ConnectorApps, ConnectorConnection } from '@/types/connectors'

/** connector-service through the gateway. Writes carry an Idempotency-Key; pass the same key only when retrying the same user action. */
const C = '/connectors'
const idem = (key?: string) => ({ headers: { 'Idempotency-Key': key ?? uuid() } })
const enc = encodeURIComponent

/** Lean mode (VITE_ENABLE_CONNECTORS off): every call rejects before any request is made, so /connectors/* is never hit. */
const gate =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  (...a: A): Promise<R> =>
    connectorsEnabled() ? fn(...a) : Promise.reject(new ApiError('not_found', 'Connectors are turned off.', 404))

export const connectorService = {
  apps: gate((signal?: AbortSignal) => api.get<ConnectorApps>(`${C}/apps`, { signal })),
  connections: gate((signal?: AbortSignal) => api.get<{ connections: ConnectorConnection[] }>(`${C}/connections`, { signal })),
  connect: gate((appId: string, key?: string) =>
    api.post<{ authorize_url: string }>(`${C}/apps/${enc(appId)}/connect`, { return_to: '/settings/connectors' }, idem(key))),
  reconnect: gate((id: string, key?: string) => api.post<{ authorize_url: string }>(`${C}/connections/${enc(id)}/reconnect`, undefined, idem(key))),
  disconnect: gate((id: string) => api.delete<void>(`${C}/connections/${enc(id)}`)),
  action: gate((id: string, signal?: AbortSignal) => api.get<ConnectorAction>(`${C}/actions/${enc(id)}`, { signal })),
  approve: gate((id: string, key?: string) => api.post<ConnectorAction>(`${C}/actions/${enc(id)}/approve`, undefined, idem(key))),
  deny: gate((id: string, key?: string) => api.post<ConnectorAction>(`${C}/actions/${enc(id)}/deny`, undefined, idem(key))),
}
