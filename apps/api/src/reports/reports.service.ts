// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { BurndownRepo } from './burndown.repo.js'
import { CycleRepo } from './cycle.repo.js'
import { dayResolver, validTimeZone } from './engine/days.js'
import { FlowRepo } from './flow.repo.js'
import { ProjectOverviewRepo } from './overview.repo.js'
import type { ProjectOverview } from './overview.types.js'
import { ReportCache } from './report-cache.js'
import { ReportsIndexRepo } from './reports-index.repo.js'
import type {
  BurndownQuery,
  CycleQuery,
  FlowQuery,
  VelocityQuery,
  VersionReportQuery,
} from './reports.schemas.js'
import type {
  BurndownReport,
  CycleReport,
  FlowReport,
  ReportsIndex,
  VelocityReport,
  VersionReport,
} from './reports.types.js'
import { VelocityRepo } from './velocity.repo.js'
import { VersionReportRepo } from './version-report.repo.js'
import { PrismaService } from '../database/prisma.service.js'
import { guarded } from '../planning/shared/refusal.js'
import { SettingsService } from '../settings/settings.service.js'

/** Les rapports d'un projet : chacun d'une requête bornée, gardé en cache quelques secondes par projet et paramètres. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly index: ReportsIndexRepo,
    private readonly burndowns: BurndownRepo,
    private readonly velocities: VelocityRepo,
    private readonly flows: FlowRepo,
    private readonly cycles: CycleRepo,
    private readonly versions: VersionReportRepo,
    private readonly overviews: ProjectOverviewRepo,
    private readonly cache: ReportCache,
    private readonly settings: SettingsService,
    private readonly prisma: PrismaService,
  ) {}

  readIndex(projectId: string): Promise<ReportsIndex> {
    return this.cache.remember(projectId, 'index', {}, () => this.index.read(projectId))
  }

  burndown(projectId: string, query: BurndownQuery): Promise<BurndownReport> {
    return this.cache.remember(projectId, 'burndown', query, async () => {
      const { dayOf } = await this.calendar()

      return guarded(() => this.burndowns.report(projectId, query, new Date(), dayOf))
    })
  }

  velocity(projectId: string, query: VelocityQuery): Promise<VelocityReport> {
    return this.cache.remember(projectId, 'velocity', query, () =>
      this.velocities.report(projectId, query),
    )
  }

  flow(projectId: string, query: FlowQuery): Promise<FlowReport> {
    return this.cache.remember(projectId, 'flow', query, async () => {
      const { timeZone, today } = await this.calendar()

      return this.flows.report(projectId, query, today, timeZone)
    })
  }

  cycleTime(projectId: string, query: CycleQuery): Promise<CycleReport> {
    return this.cache.remember(projectId, 'cycle', query, async () => {
      const { timeZone, today } = await this.calendar()
      const project = await this.prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { key: true },
      })

      return this.cycles.report(projectId, project.key, query, today, timeZone)
    })
  }

  version(projectId: string, versionId: string, query: VersionReportQuery): Promise<VersionReport> {
    return this.cache.remember(projectId, 'version', { versionId, ...query }, async () => {
      const { dayOf } = await this.calendar()

      return guarded(() => this.versions.report(projectId, versionId, query, new Date(), dayOf))
    })
  }

  /** Le tableau de bord, jamais en cache : il doit refléter le ticket qu'on vient de modifier. */
  async overview(projectId: string): Promise<ProjectOverview> {
    const { today } = await this.calendar()

    return this.overviews.read(projectId, today)
  }

  /** Le fuseau de l'instance, le jour d'aujourd'hui dans ce fuseau et la conversion d'un instant en jour. */
  private async calendar(): Promise<{
    timeZone: string
    today: string
    dayOf: ReturnType<typeof dayResolver>
  }> {
    const timeZone = validTimeZone(
      (await this.settings.value('instance.timezone')) ?? 'Europe/Paris',
    )
    const dayOf = dayResolver(timeZone)

    return { timeZone, today: dayOf(new Date()), dayOf }
  }
}
