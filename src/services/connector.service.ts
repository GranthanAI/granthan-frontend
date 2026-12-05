import { api } from '@/lib/api-client'
import { uuid } from '@/lib/utils'
import type { ConnectorAction, ConnectorApps, ConnectorConnection } from '@/types/connectors'

/** connector-service through the gateway. Writes carry an Idempotency-Key; pass the same key only when retrying the same user action. */
const C = '/connectors'
const idem = (key?: string) => ({ headers: { 'Idempotency-Key': key ?? uuid() } })
const enc = encodeURIComponent

export const connectorService = {
  apps: (signal?: AbortSignal) => api.get<ConnectorApps>(`${C}/apps`, { signal }),
  connections: (signal?: AbortSignal) => api.get<{ connections: ConnectorConnection[] }>(`${C}/connections`, { signal }),
  connect: (appId: string, key?: string) =>
    api.post<{ authorize_url: string }>(`${C}/apps/${enc(appId)}/connect`, { return_to: '/settings/connectors' }, idem(key)),
  reconnect: (id: string, key?: string) => api.post<{ authorize_url: string }>(`${C}/connections/${enc(id)}/reconnect`, undefined, idem(key)),
  disconnect: (id: string) => api.delete<void>(`${C}/connections/${enc(id)}`),
  action: (id: string, signal?: AbortSignal) => api.get<ConnectorAction>(`${C}/actions/${enc(id)}`, { signal }),
  approve: (id: string, key?: string) => api.post<ConnectorAction>(`${C}/actions/${enc(id)}/approve`, undefined, idem(key)),
  deny: (id: string, key?: string) => api.post<ConnectorAction>(`${C}/actions/${enc(id)}/deny`, undefined, idem(key)),
}
