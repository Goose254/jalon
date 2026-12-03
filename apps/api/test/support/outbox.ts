import type { PrismaService } from '../../src/database/prisma.service.js'
import type { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { OutboxWriter } from '../../src/outbox/outbox-writer.repo.js'

/** Un écrivain d'outbox pour les dépôts construits à la main : il écrit les lignes, sans réveiller de répartiteur. */
export const testOutbox = (prisma: PrismaService): OutboxWriter =>
  new OutboxWriter(prisma, { wake: () => undefined } as OutboxDispatcher)
