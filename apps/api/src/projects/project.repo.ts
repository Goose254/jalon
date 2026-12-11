// -- Imports bibliothèques --
import { PROJECT_ADMIN_ROLE } from '@jalon/shared'
import type { ProjectEntryTab } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'
import { USER_REF_SELECT, toUserRefOrNull } from '../identity/user-ref.js'
import type { UserRef, UserRefRow } from '../identity/user-ref.js'
import { createKnowledgeBase } from '../spaces/knowledge-base.repo.js'
import { seedProjectWorkflow } from '../workflow/workflow-seed.repo.js'

export type NewProject = {
  key: string
  name: string
  description?: string
  category?: string | null
  leadId?: string | null
}

export type ProjectRecord = {
  id: string
  key: string
  name: string
  description: string
  category: string | null
  leadId: string | null
  archivedAt: Date | null
}

/** Un projet avec son responsable résolu, tel que les routes le servent. */
export type ProjectRow = Omit<ProjectRecord, 'leadId'> & {
  lead: UserRef | null
  createdAt: Date
  sprintsEnabled: boolean
  timeTrackingEnabled: boolean
  entryTab: ProjectEntryTab
}

export type ProjectChange = {
  name?: string
  description?: string
  category?: string | null
  leadId?: string | null
  entryTab?: ProjectEntryTab
  timeTrackingEnabled?: boolean
}

/** Ligne de la liste d'administration : de quoi reconnaître un projet, rien de son contenu. */
export type ProjectAdminRow = {
  id: string
  key: string
  name: string
  lead: UserRef | null
  memberCount: number
  archivedAt: Date | null
}

const SELECTION = {
  id: true,
  key: true,
  name: true,
  description: true,
  category: true,
  leadId: true,
  archivedAt: true,
} as const

const ROW_SELECTION = {
  id: true,
  key: true,
  name: true,
  description: true,
  category: true,
  archivedAt: true,
  createdAt: true,
  sprintsEnabled: true,
  timeTrackingEnabled: true,
  entryTab: true,
  lead: { select: USER_REF_SELECT },
} as const

/** Une ligne de projet telle que `ROW_SELECTION` la sélectionne, avec son responsable en colonnes. */
type SelectedRow = Omit<ProjectRow, 'lead' | 'entryTab'> & {
  lead: UserRefRow | null
  entryTab: string
}

// La colonne de l'onglet est du texte : sa validité est tenue à l'écriture, par le schéma de `@jalon/shared`.
const toProjectRow = (row: SelectedRow): ProjectRow => ({
  ...row,
  entryTab: row.entryTab as ProjectEntryTab,
  lead: toUserRefOrNull(row.lead),
})

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

@Injectable()
export class ProjectRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée le projet avec son workflow par défaut et sa base de connaissances, sans accord : les appelants accordent les rôles eux-mêmes. */
  create(input: NewProject): Promise<ProjectRecord> {
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          key: input.key,
          name: input.name,
          description: input.description ?? '',
          category: input.category ?? null,
          leadId: input.leadId ?? null,
        },
        select: SELECTION,
      })
      await seedProjectWorkflow(tx, project.id)
      await createKnowledgeBase(tx, project)

      return project
    })
  }

  /** Crée le projet avec son workflow par défaut et sa base de connaissances, et accorde `project-admin` à son créateur, dans une seule transaction ; `null` quand la clé existe. */
  async createWithAdmin(input: NewProject, creatorId: string): Promise<ProjectRow | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const project = await tx.project.create({
          data: {
            key: input.key,
            name: input.name,
            description: input.description ?? '',
            category: input.category ?? null,
            leadId: input.leadId ?? null,
          },
          select: ROW_SELECTION,
        })
        await seedProjectWorkflow(tx, project.id)
        await createKnowledgeBase(tx, project)
        const role = await tx.role.findUniqueOrThrow({
          where: { slug: PROJECT_ADMIN_ROLE },
          select: { id: true },
        })
        await tx.roleBinding.create({
          data: {
            principalType: 'user',
            principalId: creatorId,
            roleId: role.id,
            scopeType: 'project',
            scopeId: project.id,
            grantedById: creatorId,
          },
        })

        return toProjectRow(project)
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null
      }
      throw error
    }
  }

  /** Projets de la liste `readableIds` seulement : le filtre de visibilité est ici, l'appelant ne le contourne pas. */
  async listReadable(
    readableIds: readonly string[],
    archived: boolean | undefined,
  ): Promise<ProjectRow[]> {
    const rows = await this.prisma.project.findMany({
      where: {
        id: { in: [...readableIds] },
        ...(archived === undefined ? {} : { archivedAt: archived ? { not: null } : null }),
      },
      select: ROW_SELECTION,
      orderBy: [{ key: 'asc' }],
    })

    return rows.map(toProjectRow)
  }

  /** Un projet par identifiant ; l'appelant a déjà établi que le compte le lit. */
  async findRow(id: string): Promise<ProjectRow | null> {
    const row = await this.prisma.project.findUnique({ where: { id }, select: ROW_SELECTION })

    return row === null ? null : toProjectRow(row)
  }

  /** Applique les changements de réglages ; `null` quand le projet n'existe plus. */
  async update(id: string, change: ProjectChange): Promise<ProjectRow | null> {
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.project.updateManyAndReturn({
        where: { id },
        data: change,
        select: { id: true },
      })
      if (updated.length > 0 && change.name !== undefined) {
        await tx.space.updateMany({ where: { projectId: id }, data: { name: change.name } })
      }

      return updated
    })

    return result.length === 0 ? null : this.findRow(id)
  }

  /** Archive ou restaure, base de connaissances comprise ; renvoie `false` quand l'état demandé est déjà celui du projet. */
  setArchived(id: string, archived: boolean): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const archivedAt = archived ? new Date() : null
      const result = await tx.project.updateMany({
        where: { id, archivedAt: archived ? null : { not: null } },
        data: { archivedAt },
      })
      if (result.count > 0) {
        await tx.space.updateMany({ where: { projectId: id }, data: { archivedAt } })
      }

      return result.count > 0
    })
  }

  /** Tous les projets pour l'administration de l'instance : identité, responsable, effectif, archivage. */
  async listForAdministration(): Promise<ProjectAdminRow[]> {
    const [projects, principals] = await Promise.all([
      this.prisma.project.findMany({
        select: {
          id: true,
          key: true,
          name: true,
          archivedAt: true,
          lead: { select: USER_REF_SELECT },
        },
        orderBy: [{ key: 'asc' }],
      }),
      this.prisma.roleBinding.groupBy({
        by: ['scopeId', 'principalId'],
        where: { scopeType: 'project' },
      }),
    ])
    const counts = new Map<string, number>()
    for (const { scopeId } of principals) {
      if (scopeId !== null) {
        counts.set(scopeId, (counts.get(scopeId) ?? 0) + 1)
      }
    }

    return projects.map((project) => ({
      ...project,
      lead: toUserRefOrNull(project.lead),
      memberCount: counts.get(project.id) ?? 0,
    }))
  }

  /** Identifiant du projet qui porte cette clé, ou `null` ; l'appelant décide ensuite si le compte le lit. */
  async findIdByKey(key: string): Promise<string | null> {
    const project = await this.prisma.project.findUnique({ where: { key }, select: { id: true } })

    return project?.id ?? null
  }

  exists(id: string): Promise<boolean> {
    return this.prisma.project.count({ where: { id } }).then((count) => count > 0)
  }
}
