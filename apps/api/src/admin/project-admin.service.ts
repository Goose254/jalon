// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import { toBindingView } from '../authz/binding.view.js'
import type { BindingView } from '../authz/binding.view.js'
import { conflict } from '../authz/conflict.js'
import { RoleRepo } from '../authz/role.repo.js'
import type { UserRef } from '../identity/user-ref.js'
import { ProjectRepo } from '../projects/project.repo.js'

/** Un projet vu par l'administrateur de l'instance : de quoi le reconnaître, rien de son contenu. */
export type ProjectAdminView = {
  id: string
  key: string
  name: string
  lead: UserRef | null
  memberCount: number
  archived: boolean
}

/** Vue d'ensemble des projets et accord qu'un administrateur se donne pour y entrer. */
@Injectable()
export class ProjectAdminService {
  constructor(
    private readonly projects: ProjectRepo,
    private readonly roles: RoleRepo,
    private readonly bindings: BindingRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<ProjectAdminView[]> {
    const rows = await this.projects.listForAdministration()

    return rows.map(({ archivedAt, ...project }) => ({ ...project, archived: archivedAt !== null }))
  }

  /**
   * Accorde à l'appelant un rôle de projet sur le projet. C'est la seule voie d'entrée d'un administrateur :
   * elle est volontairement exempte de la règle de non-escalade (il ne tient aucune clé du projet), mais
   * marquée sur l'accord et journalisée, pour que les administrateurs du projet la voient.
   */
  async selfGrant(caller: AuthzCaller, projectId: string, roleRef: string): Promise<BindingView> {
    if (!(await this.projects.exists(projectId))) {
      throw new NotFoundException()
    }
    const role = await this.roles.findByRef(roleRef)
    if (role === null || role.scope !== 'project') {
      throw new BadRequestException('Requête invalide.')
    }
    const id = await this.bindings.create({
      principalType: 'user',
      principalId: caller.userId,
      roleId: role.id,
      scopeType: 'project',
      scopeId: projectId,
      grantedById: caller.userId,
      selfGranted: true,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'project.self_grant',
      targetType: 'project',
      targetId: projectId,
      data: { bindingId: id, role: role.slug },
    })
    const row = await this.bindings.findAt({ type: 'project', id: projectId }, id, false)
    if (row === null) {
      throw new NotFoundException()
    }

    return toBindingView(row)
  }
}
