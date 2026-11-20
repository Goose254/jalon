import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MonitoringProbes } from '../../../src/monitoring/monitoring-probes.service.js'
import {
  MonitoringService,
  bounded,
  overallStatus,
} from '../../../src/monitoring/monitoring.service.js'
import type { CheckName, CheckState } from '../../../src/monitoring/monitoring.types.js'

const allOk: Record<CheckName, CheckState> = {
  database: 'ok',
  valkey: 'ok',
  migrations: 'ok',
  mail: 'ok',
  storage: 'ok',
  queues: 'ok',
}

const probes = (
  override: Partial<Record<keyof MonitoringProbes, () => Promise<CheckState>>> = {},
) =>
  ({
    database: () => Promise.resolve('ok'),
    valkeyCheck: () => Promise.resolve('ok'),
    migrations: () => Promise.resolve('ok'),
    mail: () => Promise.resolve('ok'),
    storage: () => Promise.resolve('ok'),
    queues: () => Promise.resolve('ok'),
    ...override,
  }) as unknown as MonitoringProbes

describe('état global de la supervision', () => {
  it('ok quand tout est ok', () => {
    expect(overallStatus(allOk)).toBe('ok')
  })

  it('degraded pour un avertissement ou une panne hors base, Valkey et migrations', () => {
    expect(overallStatus({ ...allOk, mail: 'warn' })).toBe('degraded')
    expect(overallStatus({ ...allOk, storage: 'fail' })).toBe('degraded')
    expect(overallStatus({ ...allOk, queues: 'fail' })).toBe('degraded')
  })

  it('down quand la base, Valkey ou les migrations échouent', () => {
    expect(overallStatus({ ...allOk, database: 'fail' })).toBe('down')
    expect(overallStatus({ ...allOk, valkey: 'fail' })).toBe('down')
    expect(overallStatus({ ...allOk, migrations: 'fail' })).toBe('down')
  })
})

describe('vérification bornée', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('une erreur vaut fail, sans en garder le message', async () => {
    expect(await bounded(() => Promise.reject(new Error('mot de passe')), 100)).toBe('fail')
  })

  it('une dépendance trop lente vaut fail au bout du délai', async () => {
    vi.useFakeTimers()
    const pending = bounded(() => new Promise(() => undefined), 2000)

    await vi.advanceTimersByTimeAsync(2000)

    expect(await pending).toBe('fail')
  })

  it('rend l état d une vérification qui répond à temps', async () => {
    expect(await bounded(() => Promise.resolve('warn'), 100)).toBe('warn')
  })
})

describe('rapport', () => {
  it('rend exactement le statut et les six vérifications', async () => {
    const report = await new MonitoringService(probes()).report()

    expect(Object.keys(report)).toEqual(['status', 'checks'])
    expect(Object.keys(report.checks).sort()).toEqual([
      'database',
      'mail',
      'migrations',
      'queues',
      'storage',
      'valkey',
    ])
    expect(report.status).toBe('ok')
  })

  it('chaque vérification en panne se lit seule, les autres ne bougent pas', async () => {
    const report = await new MonitoringService(
      probes({
        valkeyCheck: () => Promise.reject(new Error('x')),
        queues: () => Promise.resolve('warn'),
      }),
    ).report()

    expect(report).toEqual({
      status: 'down',
      checks: { ...allOk, valkey: 'fail', queues: 'warn' },
    })
  })
})
