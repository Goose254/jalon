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
import { SpaceRepo } from '../spaces/space.repo.js'

/** Un espace vu par l'administrateur de l'instance : de quoi le reconnaître, rien de son contenu. */
export type SpaceAdminView = {
  id: string
  key: string
  name: string
  projectId: string | null
  memberCount: number
  pageCount: number
  archived: boolean
}

/** Vue d'ensemble des espaces et accord qu'un administrateur se donne pour entrer dans un espace autonome. */
@Injectable()
export class SpaceAdminService {
  constructor(
    private readonly spaces: SpaceRepo,
    private readonly roles: RoleRepo,
    private readonly bindings: BindingRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<SpaceAdminView[]> {
    const rows = await this.spaces.listForAdministration()

    return rows.map(({ archivedAt, ...space }) => ({ ...space, archived: archivedAt !== null }))
  }

  /**
   * Accorde à l'appelant un rôle d'espace sur l'espace autonome : la voie d'entrée de l'administrateur, exempte
   * de la règle de non-escalade mais marquée sur l'accord et journalisée. La base de connaissances d'un projet
   * se rejoint par le projet.
   */
  async selfGrant(caller: AuthzCaller, spaceId: string, roleRef: string): Promise<BindingView> {
    const space = await this.spaces.findRow(spaceId)
    if (space === null) {
      throw new NotFoundException()
    }
    const role = await this.roles.findByRef(roleRef)
    if (space.projectId !== null || role === null || role.scope !== 'space') {
      throw new BadRequestException('Requête invalide.')
    }
    const id = await this.bindings.create({
      principalType: 'user',
      principalId: caller.userId,
      roleId: role.id,
      scopeType: 'space',
      scopeId: spaceId,
      grantedById: caller.userId,
      selfGranted: true,
    })
    if (id === null) {
      throw conflict('already_granted')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'space.self_grant',
      targetType: 'space',
      targetId: spaceId,
      data: { bindingId: id, role: role.slug },
    })
    const row = await this.bindings.findAt({ type: 'space', id: spaceId }, id, false)
    if (row === null) {
      throw new NotFoundException()
    }

    return toBindingView(row)
  }
}
