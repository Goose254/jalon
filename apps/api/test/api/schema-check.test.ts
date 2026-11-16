import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ConfigModule } from '../../src/config/config.module.js'
import { DatabaseModule } from '../../src/database/database.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import {
  CARRIED_MIGRATIONS_DIR,
  checkSchema,
  listAppliedMigrations,
  listCarriedMigrations,
} from '../../src/database/schema-check.js'

describe('checkSchema', () => {
  let prisma: PrismaService
  let scratch: string

  /** Dossier de migrations factice portant exactement les noms donnés. */
  const carrying = async (names: string[]): Promise<string> => {
    const dir = await mkdtemp(join(scratch, 'migrations-'))
    for (const name of names) {
      await mkdir(join(dir, name))
    }
    return dir
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DatabaseModule],
    }).compile()
    await moduleRef.init()
    prisma = moduleRef.get(PrismaService)
    scratch = await mkdtemp(join(tmpdir(), 'jalon-schema-'))
  })

  afterAll(async () => {
    await prisma.$disconnect()
    await rm(scratch, { recursive: true, force: true })
  })

  it("accepte une base qui porte exactement les migrations de l'image", async () => {
    expect(await checkSchema(prisma, CARRIED_MIGRATIONS_DIR)).toBeNull()
  })

  it('refuse une base en retard et nomme la migration manquante', async () => {
    const carried = await listCarriedMigrations(CARRIED_MIGRATIONS_DIR)
    const dir = await carrying([...carried, '29990101000000_future_column'])

    const message = await checkSchema(prisma, dir)

    expect(message).toContain('29990101000000_future_column')
    expect(message).toContain('manque à la base')
  })

  it("refuse une base plus récente que l'image et nomme la migration inconnue", async () => {
    const applied = (await listAppliedMigrations(prisma)).sort()
    const known = applied.slice(0, -1)
    const dir = await carrying(known)

    const message = await checkSchema(prisma, dir)

    expect(message).toContain(applied[applied.length - 1])
    expect(message).toContain('ne connaît pas')
  })
})
