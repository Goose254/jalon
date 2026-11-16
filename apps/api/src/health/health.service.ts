// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

export type DependencyState = 'up' | 'down'

export type HealthReport = {
  status: 'ok' | 'degraded'
  database: DependencyState
  valkey: DependencyState
}

/** Délai accordé à chaque dépendance avant de la déclarer indisponible. */
const PROBE_TIMEOUT_MS = 2000

const probe = async (ping: () => Promise<void>): Promise<DependencyState> => {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('délai dépassé')), PROBE_TIMEOUT_MS)
  })

  try {
    await Promise.race([ping(), timeout])
    return 'up'
  } catch {
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly valkey: ValkeyService,
  ) {}

  async check(): Promise<HealthReport> {
    const [database, valkey] = await Promise.all([
      probe(() => this.prisma.ping()),
      probe(() => this.valkey.ping()),
    ])

    return {
      status: database === 'up' && valkey === 'up' ? 'ok' : 'degraded',
      database,
      valkey,
    }
  }
}
