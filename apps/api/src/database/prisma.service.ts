// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'

// -- Imports internes --
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { PrismaClient } from './generated/client.js'

/** Client Prisma de l'application, relié à PostgreSQL par l'adaptateur `pg`. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: Env) {
    super({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) })
  }

  async onModuleInit(): Promise<void> {
    await this.$connect()
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect()
  }

  /** Échoue si la base ne répond pas. */
  async ping(): Promise<void> {
    await this.$queryRaw`SELECT 1`
  }
}
