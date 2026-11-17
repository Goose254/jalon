// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { AutomationPatch, AutomationRecord, NewAutomation } from './automation.types.js'
import type { GitlabAutomationTrigger } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'

const INCLUDE = {
  link: { select: { path: true } },
  targetStatus: { select: { id: true, name: true, category: true } },
} as const

type Row = Awaited<ReturnType<AutomationRepo['rows']>>[number]

const toRecord = (row: Row): AutomationRecord => ({
  id: row.id,
  projectId: row.projectId,
  linkId: row.linkId,
  linkPath: row.link.path,
  trigger: row.trigger,
  targetBranchPattern: row.targetBranchPattern,
  targetStatus: row.targetStatus,
  fromDone: row.fromDone,
  enabled: row.enabled,
  createdAt: row.createdAt,
})

/** Règles d'automatisation d'un projet. */
@Injectable()
export class AutomationRepo {
  constructor(private readonly prisma: PrismaService) {}

  rows(projectId: string) {
    return this.prisma.gitlabAutomation.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: INCLUDE,
    })
  }

  async list(projectId: string): Promise<AutomationRecord[]> {
    return (await this.rows(projectId)).map(toRecord)
  }

  async find(projectId: string, id: string): Promise<AutomationRecord | null> {
    const row = await this.prisma.gitlabAutomation.findFirst({
      where: { id, projectId },
      include: INCLUDE,
    })

    return row === null ? null : toRecord(row)
  }

  async create(input: NewAutomation): Promise<AutomationRecord> {
    return toRecord(await this.prisma.gitlabAutomation.create({ data: input, include: INCLUDE }))
  }

  async update(id: string, patch: AutomationPatch): Promise<AutomationRecord | null> {
    const result = await this.prisma.gitlabAutomation.updateMany({ where: { id }, data: patch })
    if (result.count === 0) {
      return null
    }
    const row = await this.prisma.gitlabAutomation.findUnique({ where: { id }, include: INCLUDE })

    return row === null ? null : toRecord(row)
  }

  async delete(projectId: string, id: string): Promise<boolean> {
    return (await this.prisma.gitlabAutomation.deleteMany({ where: { id, projectId } })).count > 0
  }

  /** Les règles actives du lien pour ce déclencheur, dans l'ordre de leur création. */
  async active(linkId: string, trigger: GitlabAutomationTrigger): Promise<AutomationRecord[]> {
    const rows = await this.prisma.gitlabAutomation.findMany({
      where: { linkId, trigger, enabled: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: INCLUDE,
    })

    return rows.map(toRecord)
  }

  /** Vrai quand le statut est un statut du projet. */
  async statusInProject(projectId: string, statusId: string): Promise<boolean> {
    return (await this.prisma.issueStatus.count({ where: { id: statusId, projectId } })) > 0
  }
}
