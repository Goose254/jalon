// -- Imports bibliothèques --
import { keysValidInScope } from '@jalon/shared'
import type { PermissionKey, RoleScope } from '@jalon/shared'
import { ForbiddenException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { AuthzService } from './authz.service.js'
import type { AuthzCaller } from './authz.service.js'
import type { ProjectResource, SpaceResource } from './authz.types.js'
import { missingKeys } from './role-keys.js'

/**
 * Règle de non-escalade : un appelant n'accorde, ne change et ne définit un rôle que si chaque clé du rôle
 * figure dans son propre jeu de clés à la portée visée. Un refus est une 403 : l'appelant lit déjà la ressource.
 */
@Injectable()
export class GrantPolicy {
  constructor(private readonly authz: AuthzService) {}

  /**
   * Clés tenues à la portée : celles d'instance, ou l'union de ses clés sur les projets (ou les espaces) qu'il
   * lit (un rôle de projet est un modèle commun à tous les projets, sans projet précis). Qui administre les
   * projets de l'instance peut s'accorder n'importe quel rôle de projet ou d'espace (accord marqué et
   * journalisé) : toutes les clés de la portée lui sont comptées, sans quoi il ne pourrait définir aucun rôle
   * avant d'y être entré.
   */
  async heldAtScope(caller: AuthzCaller, scope: RoleScope): Promise<ReadonlySet<PermissionKey>> {
    const snapshot = await this.authz.snapshotFor(caller.userId)
    if (scope === 'instance') {
      return snapshot.instance
    }
    if (snapshot.instance.has('instance.projects.administer')) {
      return new Set(keysValidInScope(scope))
    }
    const union = new Set<PermissionKey>()
    for (const keys of (scope === 'project' ? snapshot.projects : snapshot.spaces).values()) {
      if (keys.has(scope === 'project' ? 'project.read' : 'page.read')) {
        keys.forEach((key) => union.add(key))
      }
    }

    return union
  }

  /** Refuse (403) quand une clé requise manque à l'appelant sur la ressource. */
  async assertCanGrant(
    caller: AuthzCaller,
    keys: readonly PermissionKey[],
    resource?: ProjectResource | SpaceResource,
  ): Promise<void> {
    if (missingKeys(await this.authz.keysAt(caller, resource), keys).length > 0) {
      throw new ForbiddenException()
    }
  }

  /** Refuse (403) quand une clé requise manque à l'appelant à la portée d'un rôle. */
  async assertCanDefine(
    caller: AuthzCaller,
    scope: RoleScope,
    keys: readonly PermissionKey[],
  ): Promise<void> {
    if (missingKeys(await this.heldAtScope(caller, scope), keys).length > 0) {
      throw new ForbiddenException()
    }
  }
}
