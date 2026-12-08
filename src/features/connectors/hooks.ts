import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { connectorsEnabled } from '@/lib/config'
import { ApiError, toApiError } from '@/lib/errors'
import { uuid } from '@/lib/utils'
import { connectorService } from '@/services/connector.service'
import type { ConnectorAction } from '@/types/connectors'

export const ck = {
  apps: ['connectors', 'apps'] as const,
  connections: ['connectors', 'connections'] as const,
  action: (id: string) => ['connectors', 'action', id] as const,
}

/** One Idempotency-Key per user action; kept only until that action succeeds, so a retry of the same click reuses it. */
const keys = new Map<string, string>()
function keyFor(scope: string): string {
  let k = keys.get(scope)
  if (!k) keys.set(scope, (k = uuid()))
  return k
}
const run = async <T,>(scope: string, fn: (key: string) => Promise<T>): Promise<T> => {
  const out = await fn(keyFor(scope))
  keys.delete(scope)
  return out
}
/** A definite answer from the server (4xx) ends the action, so the next click is a new one. */
const settle = (scope: string, e: unknown) => {
  const err = toApiError(e)
  if (err.status !== null && err.status >= 400 && err.status < 500) keys.delete(scope)
}
const guard = <T,>(scope: string, fn: (key: string) => Promise<T>) =>
  run(scope, fn).catch((e) => {
    settle(scope, e)
    throw e
  })

export const useConnectorApps = () => useQuery({ queryKey: ck.apps, queryFn: ({ signal }) => connectorService.apps(signal), retry: false, enabled: connectorsEnabled() })
export const useConnections = () => useQuery({ queryKey: ck.connections, queryFn: ({ signal }) => connectorService.connections(signal), retry: false, enabled: connectorsEnabled() })

function useInvalidate() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: ck.apps }), qc.invalidateQueries({ queryKey: ck.connections })])
}

export const useConnect = () => useMutation({ mutationFn: (appId: string) => guard(`connect:${appId}`, (k) => connectorService.connect(appId, k)) })
export const useReconnect = () => useMutation({ mutationFn: (id: string) => guard(`reconnect:${id}`, (k) => connectorService.reconnect(id, k)) })
export function useDisconnect() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (id: string) => connectorService.disconnect(id), onSuccess: () => invalidate() })
}

const POLL_MS = 2000
export function useConnectorAction(id: string) {
  return useQuery({
    queryKey: ck.action(id),
    queryFn: ({ signal }) => connectorService.action(id, signal),
    retry: false,
    enabled: connectorsEnabled(),
    refetchInterval: (q) => {
      const s = q.state.data?.status
      return s === 'pending' || s === 'approved' ? POLL_MS : false
    },
  })
}

function useDecision(kind: 'approve' | 'deny', id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => guard(`${kind}:${id}`, (k) => connectorService[kind](id, k)),
    onSuccess: (a: ConnectorAction | undefined) => {
      if (a && typeof a === 'object' && 'status' in a) qc.setQueryData(ck.action(id), a)
      return qc.invalidateQueries({ queryKey: ck.action(id) })
    },
  })
}
export const useApprove = (id: string) => useDecision('approve', id)
export const useDeny = (id: string) => useDecision('deny', id)

export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404
