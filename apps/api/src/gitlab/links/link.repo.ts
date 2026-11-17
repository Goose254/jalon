// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { LinkPatch, LinkRecord, NewLink } from './link.types.js'
import type { GitlabConnection, GitlabLink } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'
import { toConnectionRecord } from '../connections/connection.repo.js'

type Row = GitlabLink & { connection: GitlabConnection; project: { key: string } }

const toRecord = (row: Row): LinkRecord => ({
  id: row.id,
  projectId: row.projectId,
  projectKey: row.project.key,
  connection: toConnectionRecord(row.connection),
  gitlabProjectId: row.gitlabProjectId,
  path: row.path,
  name: row.name,
  webUrl: row.webUrl,
  defaultBranch: row.defaultBranch,
  hookId: row.hookId,
  hookSecretSealed: row.hookSecretSealed,
  enabled: row.enabled,
  syncReleasesIn: row.syncReleasesIn,
  syncReleasesOut: row.syncReleasesOut,
  reconciledAt: row.reconciledAt,
  createdAt: row.createdAt,
})

const INCLUDE = { connection: true, project: { select: { key: true } } } as const

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Liens entre les projets de l'application et des projets GitLab. */
@Injectable()
export class LinkRepo {
  constructor(private readonly prisma: PrismaService) {}

  async listByProject(projectId: string): Promise<LinkRecord[]> {
    const rows = await this.prisma.gitlabLink.findMany({
      where: { projectId },
      orderBy: [{ path: 'asc' }, { id: 'asc' }],
      include: INCLUDE,
    })

    return rows.map(toRecord)
  }

  async find(id: string): Promise<LinkRecord | null> {
    const row = await this.prisma.gitlabLink.findUnique({ where: { id }, include: INCLUDE })

    return row === null ? null : toRecord(row)
  }

  /** Le lien du projet ; un lien d'un autre projet est introuvable. */
  async findInProject(projectId: string, id: string): Promise<LinkRecord | null> {
    const row = await this.prisma.gitlabLink.findFirst({
      where: { id, projectId },
      include: INCLUDE,
    })

    return row === null ? null : toRecord(row)
  }

  async exists(projectId: string, connectionId: string, gitlabProjectId: number): Promise<boolean> {
    return (
      (await this.prisma.gitlabLink.count({
        where: { projectId, connectionId, gitlabProjectId },
      })) > 0
    )
  }

  /** Crée le lien ; `null` quand ce projet GitLab est déjà relié à ce projet par cette connexion. */
  async create(input: NewLink): Promise<LinkRecord | null> {
    try {
      return toRecord(await this.prisma.gitlabLink.create({ data: input, include: INCLUDE }))
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  async update(id: string, patch: LinkPatch): Promise<LinkRecord | null> {
    const result = await this.prisma.gitlabLink.updateMany({ where: { id }, data: patch })
    if (result.count === 0) {
      return null
    }

    return this.find(id)
  }

  async delete(id: string): Promise<boolean> {
    return (await this.prisma.gitlabLink.deleteMany({ where: { id } })).count > 0
  }

  /** Les liens actifs du projet : ceux dont une action ou une règle peut se servir. */
  async enabledByProject(projectId: string): Promise<LinkRecord[]> {
    const rows = await this.prisma.gitlabLink.findMany({
      where: { projectId, enabled: true },
      orderBy: [{ path: 'asc' }, { id: 'asc' }],
      include: INCLUDE,
    })

    return rows.map(toRecord)
  }

  /** L'origine de la connexion de chaque lien du projet, par identifiant de lien. */
  async connectionOrigins(projectId: string): Promise<Map<string, string>> {
    const rows = await this.prisma.gitlabLink.findMany({
      where: { projectId },
      select: { id: true, connection: { select: { baseUrl: true } } },
    })

    return new Map(rows.map((row) => [row.id, new URL(row.connection.baseUrl).origin]))
  }
}
