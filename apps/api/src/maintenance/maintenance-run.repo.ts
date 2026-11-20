// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

export type JobRunRow = {
  job: string
  lastFinishedAt: Date | null
  lastOk: boolean | null
}

/** Dernier passage de chaque tâche de maintenance. */
@Injectable()
export class MaintenanceRunRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée la ligne de la tâche, ou met à jour sa période. */
  async ensure(job: string, everySeconds: number): Promise<void> {
    await this.prisma.maintenanceJobRun.upsert({
      where: { job },
      create: { job, everySeconds },
      update: { everySeconds },
    })
  }

  find(job: string): Promise<JobRunRow | null> {
    return this.prisma.maintenanceJobRun.findUnique({
      where: { job },
      select: { job: true, lastFinishedAt: true, lastOk: true },
    })
  }

  async markStarted(job: string, everySeconds: number, now: Date): Promise<void> {
    await this.prisma.maintenanceJobRun.upsert({
      where: { job },
      create: { job, everySeconds, lastStartedAt: now },
      update: { lastStartedAt: now },
    })
  }

  async markSucceeded(job: string, now: Date, count: number): Promise<void> {
    await this.prisma.maintenanceJobRun.update({
      where: { job },
      data: {
        lastFinishedAt: now,
        lastSuccessAt: now,
        lastOk: true,
        lastCode: null,
        lastCount: count,
        failures: 0,
      },
    })
  }

  async markFailed(job: string, now: Date, code: string): Promise<void> {
    await this.prisma.maintenanceJobRun.update({
      where: { job },
      data: { lastFinishedAt: now, lastOk: false, lastCode: code, failures: { increment: 1 } },
    })
  }
}
