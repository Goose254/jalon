// -- Imports bibliothèques --
import { isPermissionKey, isValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { AuthzRepo } from './authz.repo.js'
import { EMPTY_SNAPSHOT } from './authz.types.js'
import type { Decision, ProjectResource, Snapshot } from './authz.types.js'
import { buildSnapshot } from './snapshot.build.js'
import { SnapshotCache } from './snapshot.cache.js'

/** L'appelant, réduit à ce que l'évaluation lit : son compte. */
export type AuthzCaller = { userId: string }

/**
 * Évaluateur des droits. Le jeu de clés d'un compte actif est construit depuis ses accords (directs et par
 * groupe) puis mis en cache ; un compte inactif ou inconnu n'a aucune clé et rien n'est mis en cache pour lui.
 * Toute panne (base, cache) remonte comme une erreur : l'appelant refuse. Une écriture qui peut changer un
 * droit appelle `bumpVersion` une fois sa transaction validée.
 */
@Injectable()
export class AuthzService {
  private readonly logger = new Logger(AuthzService.name)

  constructor(
    private readonly repo: AuthzRepo,
    private readonly cache: SnapshotCache,
  ) {}

  async snapshotFor(userId: string): Promise<Snapshot> {
    const { version, snapshot } = await this.cache.read(userId)
    if (snapshot !== null) {
      return snapshot
    }
    if ((await this.repo.userStatus(userId)) !== 'active') {
      return EMPTY_SNAPSHOT
    }
    const built = buildSnapshot(await this.repo.grantsOf(userId), (reason) =>
      this.logger.warn(`Accord écarté pour le compte ${userId} : ${reason}`),
    )
    await this.cache.write(userId, version, built)

    return built
  }

  /**
   * Verdict pour une clé. Sans ressource, la clé doit être valide à l'instance ; avec un projet, elle doit
   * l'être pour un projet et l'appelant doit d'abord pouvoir lire ce projet (`project.read`), sinon le projet
   * est caché. Une clé hors catalogue ou hors portée est refusée.
   */
  async check(
    caller: AuthzCaller,
    key: PermissionKey,
    resource?: ProjectResource,
  ): Promise<Decision> {
    if (!isPermissionKey(key)) {
      return 'forbidden'
    }
    const snapshot = await this.snapshotFor(caller.userId)
    if (resource === undefined) {
      return isValidInScope(key, 'instance') && snapshot.instance.has(key) ? 'allow' : 'forbidden'
    }
    const held = snapshot.projects.get(resource.projectId)
    if (held?.has('project.read') !== true) {
      return 'hidden'
    }

    return isValidInScope(key, 'project') && held.has(key) ? 'allow' : 'forbidden'
  }

  async can(caller: AuthzCaller, key: PermissionKey, resource?: ProjectResource): Promise<boolean> {
    return (await this.check(caller, key, resource)) === 'allow'
  }

  /**
   * Vrai quand le compte est actif et lit le projet. Seul juge de « peut lire » pour désigner une personne
   * (responsable, mention, observateur) comme pour lister celles qu'on peut désigner : un compte inactif a un
   * jeu de clés vide.
   */
  canReadProject(userId: string, projectId: string): Promise<boolean> {
    return this.can({ userId }, 'project.read', { projectId })
  }

  /** Identifiants des projets que l'appelant peut lire : la seule base des listes de projets. */
  async readableProjectIds(caller: AuthzCaller): Promise<string[]> {
    const { projects } = await this.snapshotFor(caller.userId)

    return [...projects].filter(([, keys]) => keys.has('project.read')).map(([id]) => id)
  }

  /** Clés de l'appelant à l'instance ou, avec un projet, sur ce projet (vide quand il ne le lit pas). */
  async keysAt(
    caller: AuthzCaller,
    resource?: ProjectResource,
  ): Promise<ReadonlySet<PermissionKey>> {
    const snapshot = await this.snapshotFor(caller.userId)
    if (resource === undefined) {
      return snapshot.instance
    }
    const held = snapshot.projects.get(resource.projectId)

    return held?.has('project.read') === true ? held : new Set()
  }

  /** Clés d'instance de l'appelant, triées : ce que l'interface en montre. */
  async instancePermissions(caller: AuthzCaller): Promise<PermissionKey[]> {
    return [...(await this.keysAt(caller))].sort()
  }

  /** Invalide tous les jeux de clés ; à appeler après la validation de toute écriture de rôle, d'accord ou de groupe. */
  bumpVersion(): Promise<void> {
    return this.cache.bump()
  }

  /** Invalide les jeux de clés et supprime celui du compte ; à appeler quand son statut change. */
  async accountChanged(userId: string): Promise<void> {
    await this.cache.bump()
    await this.cache.forget(userId)
  }
}
