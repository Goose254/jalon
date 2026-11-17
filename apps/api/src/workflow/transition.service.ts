// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { TransitionRepo } from './transition.repo.js'
import type { NewTransition, TransitionChange } from './transition.repo.js'
import type { TransitionView } from './workflow.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { RoleRepo } from '../authz/role.repo.js'

/** Transitions d'un projet : création, réglages et suppression ; les rôles cités sont des rôles de projet. */
@Injectable()
export class TransitionService {
  constructor(
    private readonly transitions: TransitionRepo,
    private readonly roles: RoleRepo,
    private readonly audit: AuditService,
  ) {}

  async create(
    caller: AuthzCaller,
    projectId: string,
    input: NewTransition,
  ): Promise<TransitionView> {
    await this.requireProjectRoles(input.roleIds)
    const created = await this.transitions.create(projectId, input)
    if (created === 'bad_reference' || created === null) {
      throw new BadRequestException('Requête invalide.')
    }
    await this.record(caller, 'transition_create', created.id, {
      projectId,
      name: created.name,
      from: created.fromStatusId,
      to: created.toStatusId,
    })

    return created
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    change: TransitionChange,
  ): Promise<TransitionView> {
    if (change.roleIds !== undefined) {
      await this.requireProjectRoles(change.roleIds)
    }
    const updated = await this.transitions.update(projectId, id, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    if (updated === 'bad_reference') {
      throw new BadRequestException('Requête invalide.')
    }
    await this.record(caller, 'transition_update', id, {
      projectId,
      fields: Object.keys(change).sort(),
    })

    return updated
  }

  async delete(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    if (!(await this.transitions.delete(projectId, id))) {
      throw new NotFoundException()
    }
    await this.record(caller, 'transition_delete', id, { projectId })
  }

  /** Un rôle inconnu ou d'une autre portée que le projet est une requête invalide. */
  private async requireProjectRoles(roleIds: readonly string[]): Promise<void> {
    for (const roleId of roleIds) {
      if ((await this.roles.findById(roleId))?.scope !== 'project') {
        throw new BadRequestException('Requête invalide.')
      }
    }
  }

  private record(caller: AuthzCaller, action: string, id: string, data: JsonValue): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `workflow.${action}`,
      targetType: 'workflow_transition',
      targetId: id,
      data,
    })
  }
}
