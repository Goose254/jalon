// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { TokenNarrowing } from './service-account.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { BindingRepo } from '../authz/binding.repo.js'
import { GrantPolicy } from '../authz/grant-policy.js'

/**
 * Règle de non-escalade appliquée à ce qu'un compte de service porte : qui émet un jeton ou réactive le compte
 * tient lui-même, sur chaque projet et chaque espace où le compte a un accord, toutes les clés que ce jeton
 * (ou le compte) y porterait. Le refus est une 403 sans rien dire de la ressource.
 */
@Injectable()
export class DelegationPolicy {
  constructor(
    private readonly bindings: BindingRepo,
    private readonly policy: GrantPolicy,
  ) {}

  /** Sans `narrowing`, tous les accords du compte comptent ; avec lui, ceux qu'il laisse atteindre, réduits à ses clés. */
  async assertCanDelegate(
    caller: AuthzCaller,
    accountId: string,
    narrowing: TokenNarrowing | null = null,
  ): Promise<void> {
    const targeted = narrowing?.projects !== undefined || narrowing?.spaces !== undefined
    for (const grant of await this.bindings.listOfPrincipal('service_account', accountId)) {
      const onSpace = grant.scopeType === 'space'
      const scopeId = onSpace ? grant.space?.id : grant.project?.id
      const reached = onSpace ? narrowing?.spaces : narrowing?.projects
      if (scopeId === undefined || (targeted && !(reached ?? []).includes(scopeId))) {
        continue
      }
      const carried =
        narrowing?.permissions === undefined
          ? grant.role.keys
          : grant.role.keys.filter((key) => narrowing.permissions?.includes(key))
      await this.policy.assertCanGrant(
        caller,
        carried,
        onSpace ? { spaceId: scopeId, projectId: null } : { projectId: scopeId },
      )
    }
  }
}
