export type CheckState = 'ok' | 'warn' | 'fail'

export const CHECK_NAMES = [
  'database',
  'valkey',
  'migrations',
  'mail',
  'storage',
  'queues',
] as const

export type CheckName = (typeof CHECK_NAMES)[number]

/** Rien de plus que des états : ni version, ni hôte, ni compte, ni message d'erreur. */
export type MonitoringReport = {
  status: 'ok' | 'degraded' | 'down'
  checks: Record<CheckName, CheckState>
}

/** Une vérification : rend son état, ou lève une erreur, ce qui vaut `fail`. */
export type Probe = () => Promise<CheckState>
