import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuditModule } from '../../src/audit/audit.module.js'
import { AuditService } from '../../src/audit/audit.service.js'
import { ConfigModule } from '../../src/config/config.module.js'
import { DatabaseModule } from '../../src/database/database.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'

describe('journal d audit en ajout seul', () => {
  let prisma: PrismaService
  let audit: AuditService
  let close: () => Promise<void>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DatabaseModule, AuditModule],
    }).compile()
    await moduleRef.init()
    prisma = moduleRef.get(PrismaService)
    audit = moduleRef.get(AuditService)
    close = () => moduleRef.close()
  })

  afterAll(async () => {
    await close()
  })

  const insertOne = async (): Promise<string> => {
    const marker = `test.${crypto.randomUUID()}`
    await audit.record({ actorId: null, action: marker, data: { a: 1 }, ip: '203.0.113.7' })

    return marker
  }

  it('enregistre un événement par AuditService', async () => {
    const marker = await insertOne()

    const row = await prisma.auditEvent.findFirstOrThrow({ where: { action: marker } })

    expect(row).toMatchObject({ actorId: null, data: { a: 1 }, ip: '203.0.113.7' })
  })

  it('refuse un UPDATE', async () => {
    const marker = await insertOne()

    await expect(
      prisma.auditEvent.updateMany({ where: { action: marker }, data: { action: 'falsifié' } }),
    ).rejects.toThrow(/ajout seul/)
    await expect(
      prisma.$executeRaw`UPDATE audit_event SET ip = NULL WHERE action = ${marker}`,
    ).rejects.toThrow(/ajout seul/)
  })

  it('refuse un DELETE', async () => {
    const marker = await insertOne()

    await expect(prisma.auditEvent.deleteMany({ where: { action: marker } })).rejects.toThrow(
      /ajout seul/,
    )
    expect(await prisma.auditEvent.count({ where: { action: marker } })).toBe(1)
  })
})
