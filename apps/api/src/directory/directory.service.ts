// -- Imports bibliothèques --
import type { AvatarRef, PermissionKey } from '@jalon/shared'
import { ForbiddenException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { GroupRepo } from '../authz/group.repo.js'
import type { GroupRecord } from '../authz/group.repo.js'
import { UserRepo } from '../identity/user.repo.js'

export const DIRECTORY_LIMIT = 20

/** Clés d'instance dont l'écran a besoin de désigner un compte. */
const INSTANCE_KEYS: readonly PermissionKey[] = [
  'instance.roles.manage',
  'instance.groups.manage',
  'instance.projects.create',
]

/** Clés de projet dont l'écran a besoin de désigner un compte (membres, responsable). */
const PROJECT_KEYS: readonly PermissionKey[] = ['project.members.manage', 'project.settings.manage']

export type DirectoryUser = {
  id: string
  displayName: string
  email: string
  jobTitle: string | null
  avatar: AvatarRef
}

/**
 * Annuaire des comptes actifs, pour désigner un compte dans un écran d'administration. Il révèle qui a un
 * compte : il n'est donc ouvert qu'aux appelants qui détiennent une clé qui en a besoin.
 */
@Injectable()
export class DirectoryService {
  constructor(
    private readonly users: UserRepo,
    private readonly groups: GroupRepo,
    private readonly authz: AuthzService,
  ) {}

  async search(caller: AuthzCaller, query: string | undefined): Promise<DirectoryUser[]> {
    await this.assertAllowed(caller)

    return query === undefined ? [] : this.users.searchActive(query, DIRECTORY_LIMIT)
  }

  /** Groupes dont le nom contient le texte : même règle d'accès que la recherche de comptes. */
  async searchGroups(caller: AuthzCaller, query: string | undefined): Promise<GroupRecord[]> {
    await this.assertAllowed(caller)

    return query === undefined ? [] : this.groups.search(query, DIRECTORY_LIMIT)
  }

  private async assertAllowed(caller: AuthzCaller): Promise<void> {
    const snapshot = await this.authz.snapshotFor(caller.userId)
    const allowed =
      INSTANCE_KEYS.some((key) => snapshot.instance.has(key)) ||
      [...snapshot.projects.values()].some(
        (keys) => keys.has('project.read') && PROJECT_KEYS.some((key) => keys.has(key)),
      )
    if (!allowed) {
      throw new ForbiddenException()
    }
  }
}
