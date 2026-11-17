// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { ProjectRepo } from './project.repo.js'
import type { NewProject, ProjectChange, ProjectRow } from './project.repo.js'
import type { ProjectView } from './project.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { UserRepo } from '../identity/user.repo.js'

export type ArchivedFilter = boolean | undefined

/** Projets : création, lecture bornée par les droits de l'appelant, réglages et archivage. */
@Injectable()
export class ProjectService {
  constructor(
    private readonly projects: ProjectRepo,
    private readonly users: UserRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  /** Crée le projet ; le responsable par défaut est le créateur, qui reçoit `project-admin`. */
  async create(
    caller: AuthzCaller,
    input: Omit<NewProject, 'leadId'> & { leadId?: string },
  ): Promise<ProjectView> {
    const leadId = input.leadId ?? caller.userId
    await this.requireActiveUser(leadId)
    const project = await this.projects.createWithAdmin({ ...input, leadId }, caller.userId)
    if (project === null) {
      // La clé est unique sur toute l'instance : ce refus révèle qu'elle existe, mais la route n'est ouverte
      // qu'à qui peut créer des projets.
      throw conflict('key_taken')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'project.create',
      targetType: 'project',
      targetId: project.id,
      data: { key: project.key, name: project.name },
    })

    return this.view(caller, project)
  }

  /** Les projets que l'appelant lit, chacun avec ses clés ; jamais un compte ni un indice des autres. */
  async list(caller: AuthzCaller, archived: ArchivedFilter): Promise<ProjectView[]> {
    const readable = await this.authz.readableProjectIds(caller)
    const rows = await this.projects.listReadable(readable, archived)

    return Promise.all(rows.map((row) => this.view(caller, row)))
  }

  async get(caller: AuthzCaller, projectId: string): Promise<ProjectView> {
    return this.view(caller, await this.require(projectId))
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    change: ProjectChange,
  ): Promise<ProjectView> {
    const current = await this.require(projectId)
    if (
      change.leadId !== undefined &&
      change.leadId !== null &&
      change.leadId !== current.lead?.id
    ) {
      await this.requireActiveUser(change.leadId)
    }
    const updated = await this.projects.update(projectId, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'project.update',
      targetType: 'project',
      targetId: projectId,
      data: { fields: Object.keys(change).sort() },
    })

    return this.view(caller, updated)
  }

  /** Archive ou restaure ; sans effet (et sans événement) quand le projet est déjà dans l'état demandé. */
  async setArchived(
    caller: AuthzCaller,
    projectId: string,
    archived: boolean,
  ): Promise<ProjectView> {
    await this.require(projectId)
    if (await this.projects.setArchived(projectId, archived)) {
      await this.authz.bumpVersion()
      await this.audit.record({
        actorId: caller.userId,
        action: archived ? 'project.archive' : 'project.restore',
        targetType: 'project',
        targetId: projectId,
      })
    }

    return this.get(caller, projectId)
  }

  private async require(projectId: string): Promise<ProjectRow> {
    const row = await this.projects.findRow(projectId)
    if (row === null) {
      throw new NotFoundException()
    }

    return row
  }

  /** Un responsable est un compte actif ; un identifiant inconnu ou inactif est une requête invalide. */
  private async requireActiveUser(userId: string): Promise<void> {
    if ((await this.users.findById(userId))?.status !== 'active') {
      throw new BadRequestException('Requête invalide.')
    }
  }

  private async view(caller: AuthzCaller, row: ProjectRow): Promise<ProjectView> {
    const keys = await this.authz.keysAt(caller, { projectId: row.id })

    return { ...row, permissions: [...keys].sort() }
  }
}
