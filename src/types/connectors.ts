export type ConnectorStatus = 'not_connected' | 'active' | 'needs_reauth'

export interface ConnectorApp {
  app_id: string
  name: string
  description: string
  icon: string
  manage_url: string | null
  enabled: boolean
  status: ConnectorStatus
  connection_id?: string | null
  account_label?: string | null
  revoke_at_app: boolean
}

export interface ConnectorApps {
  catalog_version?: string | number
  limits_known: boolean
  connections_used: number
  connections_allowed: number | null
  apps: ConnectorApp[]
}

export interface ConnectorConnection {
  id: string
  app_id: string
  app_name: string
  status: string
  account_label: string | null
  created_at: string
  last_used_at: string | null
  needs_reauth_since: string | null
  revoke_at_app: boolean
}

export type ActionStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'done' | 'failed'

export interface ConnectorAction {
  id: string
  status: ActionStatus
  app_id: string
  app_name: string
  icon: string
  tool: string
  summary: string
  created_at: string
  expires_at: string
  decided_at: string | null
  error_code: string | null
  result_url: string | null
  result_excerpt: string | null
}
