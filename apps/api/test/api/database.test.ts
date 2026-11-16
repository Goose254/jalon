import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ConfigModule } from '../../src/config/config.module.js'
import { DatabaseModule } from '../../src/database/database.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'

describe('PrismaService', () => {
  let prisma: PrismaService

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DatabaseModule],
    }).compile()
    await moduleRef.init()
    prisma = moduleRef.get(PrismaService)
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('se connecte à la base de test', async () => {
    const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`

    expect(rows[0]?.name).toBe('jalon_test')
  })
})
