// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { MonitoringProbes } from './monitoring-probes.service.js'
import { CHECK_TIMEOUT_MS } from './monitoring.constants.js'
import { CHECK_NAMES } from './monitoring.types.js'
import type { CheckName, CheckState, MonitoringReport, Probe } from './monitoring.types.js'

/** Lance la vérification ; une erreur ou un dépassement de délai valent `fail`. */
export const bounded = async (probe: Probe, timeoutMs: number): Promise<CheckState> => {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<'fail'>((resolve) => {
    timer = setTimeout(() => resolve('fail'), timeoutMs)
  })

  try {
    return await Promise.race([probe(), timeout])
  } catch {
    return 'fail'
  } finally {
    clearTimeout(timer)
  }
}

/** `down` quand la base, Valkey ou les migrations échouent ; `degraded` pour tout autre écart. */
export const overallStatus = (
  checks: Record<CheckName, CheckState>,
): MonitoringReport['status'] => {
  if (checks.database === 'fail' || checks.valkey === 'fail' || checks.migrations === 'fail') {
    return 'down'
  }

  return CHECK_NAMES.every((name) => checks[name] === 'ok') ? 'ok' : 'degraded'
}

/** Rapport de supervision : les six vérifications tournent ensemble, chacune bornée. */
@Injectable()
export class MonitoringService {
  constructor(private readonly probes: MonitoringProbes) {}

  async report(timeoutMs: number = CHECK_TIMEOUT_MS): Promise<MonitoringReport> {
    const probes: Record<CheckName, Probe> = {
      database: () => this.probes.database(),
      valkey: () => this.probes.valkeyCheck(),
      migrations: () => this.probes.migrations(),
      mail: () => this.probes.mail(),
      storage: () => this.probes.storage(),
      queues: () => this.probes.queues(),
    }
    const states = await Promise.all(
      CHECK_NAMES.map(async (name) => [name, await bounded(probes[name], timeoutMs)] as const),
    )
    const checks = Object.fromEntries(states) as Record<CheckName, CheckState>

    return { status: overallStatus(checks), checks }
  }
}
