import { describe, expect, it } from 'vitest'

import type { PrismaService } from '../../../src/database/prisma.service.js'
import { HealthService } from '../../../src/health/health.service.js'
import type { ValkeyService } from '../../../src/valkey/valkey.service.js'

const build = (databaseUp: boolean, valkeyUp: boolean): HealthService => {
  const ping = (up: boolean) => (): Promise<void> =>
    up ? Promise.resolve() : Promise.reject(new Error('indisponible'))

  return new HealthService(
    { ping: ping(databaseUp) } as unknown as PrismaService,
    { ping: ping(valkeyUp) } as unknown as ValkeyService,
  )
}

describe('HealthService', () => {
  it('signale ok quand les deux dépendances répondent', async () => {
    expect(await build(true, true).check()).toEqual({
      status: 'ok',
      database: 'up',
      valkey: 'up',
    })
  })

  it('signale la dépendance en panne et un état dégradé', async () => {
    expect(await build(false, true).check()).toEqual({
      status: 'degraded',
      database: 'down',
      valkey: 'up',
    })
    expect(await build(true, false).check()).toEqual({
      status: 'degraded',
      database: 'up',
      valkey: 'down',
    })
  })
})
