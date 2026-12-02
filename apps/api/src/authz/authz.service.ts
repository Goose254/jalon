// -- Imports bibliothèques --
import { isPermissionKey, isValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { AuthzRepo } from './authz.repo.js'
import { EMPTY_SNAPSHOT } from './authz.types.js'
import type {
  Decision,
  PageResource,
  ProjectResource,
  Snapshot,
  SpaceResource,
} from './authz.types.js'
import { connectionNarrowed, currentNarrowing, narrowSnapshot } from './narrowing.js'
import { buildSnapshot } from './snapshot.build.js'
import { SnapshotCache } from './snapshot.cache.js'
import { SpaceAccessRepo } from './space-access.repo.js'

/** Clés qui exigent aussi de figurer sur la liste d'édition d'une page dont une restriction d'édition pèse. */
const EDIT_GATED: ReadonlySet<PermissionKey> = new Set(['page.create', 'page.edit', 'page.delete'])

/**
 * L'appelant, réduit à ce que l'évaluation lit : son compte et, pour une connexion d'assistant, la connexion, dont la
 * restriction doit alors être posée sur la requête.
 */
export type AuthzCaller = { userId: string; connection?: { id: string } }

/**
 * Évaluateur des droits. Le jeu de clés d'un compte actif est construit depuis ses accords (directs et par
 * groupe) puis mis en cache ; un compte inactif ou inconnu n'a aucune clé et rien n'est mis en cache pour lui.
 * Toute panne (base, cache) remonte comme une erreur : l'appelant refuse. Une écriture qui peut changer un
 * droit appelle `bumpVersion` une fois sa transaction validée.
 */
@Injectable()
export class AuthzService {
  private readonly logger = new Logger(AuthzService.name)
  private readonly listeners: (() => Promise<void>)[] = []

  constructor(
    private readonly repo: AuthzRepo,
    private readonly cache: SnapshotCache,
    private readonly spaces: SpaceAccessRepo,
  ) {}

  /**
   * Jeu de clés du compte. Quand la requête en cours est authentifiée par un jeton restreint de ce compte, le jeu
   * est croisé avec la restriction du jeton : tout contrôle de la requête passe par ici, aucun ne l'ignore. Pour une
   * connexion d'assistant, la restriction de cette connexion est exigée : sans elle, l'évaluation échoue au lieu de
   * rendre tous les droits de la personne.
   */
  async snapshotFor(userId: string, connectionId?: string): Promise<Snapshot> {
    if (connectionId !== undefined && !connectionNarrowed(userId, connectionId)) {
      throw new Error("Connexion d'assistant sans sa restriction : évaluation refusée.")
    }
    const base = await this.accountSnapshot(userId)
    const narrowing = currentNarrowing()

    return narrowing !== null && narrowing.userId === userId
      ? narrowSnapshot(base, narrowing)
      : base
  }

  private snapshotOf(caller: AuthzCaller): Promise<Snapshot> {
    return this.snapshotFor(caller.userId, caller.connection?.id)
  }

  private async accountSnapshot(userId: string): Promise<Snapshot> {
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
    const snapshot = await this.snapshotOf(caller)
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
    const { projects } = await this.snapshotOf(caller)

    return [...projects].filter(([, keys]) => keys.has('project.read')).map(([id]) => id)
  }

  /**
   * Clés de l'appelant à l'instance ou, avec un projet ou un espace, sur cette ressource (vide quand il ne la
   * lit pas).
   */
  async keysAt(
    caller: AuthzCaller,
    resource?: ProjectResource | SpaceResource,
  ): Promise<ReadonlySet<PermissionKey>> {
    const snapshot = await this.snapshotOf(caller)
    if (resource === undefined) {
      return snapshot.instance
    }
    if ('spaceId' in resource) {
      return (await this.spaceKeys(snapshot, resource)) ?? new Set()
    }
    const held = snapshot.projects.get(resource.projectId)

    return held?.has('project.read') === true ? held : new Set()
  }

  /**
   * Verdict pour une clé sur un espace. La base de connaissances d'un projet suit le projet : elle exige de lire
   * le projet et `page.read`, et ses clés sont celles du projet. Un espace autonome exige `page.read` sur lui.
   */
  async checkSpace(
    caller: AuthzCaller,
    key: PermissionKey,
    resource: SpaceResource,
  ): Promise<Decision> {
    if (!isPermissionKey(key)) {
      return 'forbidden'
    }
    const held = await this.spaceKeys(await this.snapshotOf(caller), resource)
    if (held === null) {
      return 'hidden'
    }

    return held.has(key) ? 'allow' : 'forbidden'
  }

  /** Verdict pour une clé sur une page : son espace d'abord, puis les restrictions qui pèsent sur elle. */
  async checkPage(
    caller: AuthzCaller,
    key: PermissionKey,
    resource: PageResource,
  ): Promise<Decision> {
    if (!isPermissionKey(key)) {
      return 'forbidden'
    }
    const held = await this.pageKeys(caller, resource)
    if (held === null) {
      return 'hidden'
    }

    return held.has(key) ? 'allow' : 'forbidden'
  }

  /**
   * Clés de l'appelant sur une page, ou `null` quand elle est cachée (inconnue, espace illisible, ou une
   * restriction de lecture, de la page ou d'un ancêtre, qui ne le liste pas). Une restriction d'édition qui ne
   * le liste pas retire les clés d'écriture. Aucune exception pour l'administrateur de l'instance.
   */
  async pageKeys(
    caller: AuthzCaller,
    resource: PageResource,
  ): Promise<ReadonlySet<PermissionKey> | null> {
    const snapshot = await this.snapshotOf(caller)
    if (snapshot.projects.size === 0 && snapshot.spaces.size === 0) {
      return null
    }
    const access = await this.spaces.pageAccess(resource.pageId)
    if (access === null) {
      return null
    }
    const held = this.containerKeys(snapshot, access.spaceId, access.projectId)
    if (held === null) {
      return null
    }
    if (access.viewRestrictors.length > 0) {
      const listed = await this.spaces.listedOn(caller.userId, access.viewRestrictors, 'view')
      if (listed.size !== access.viewRestrictors.length) {
        return null
      }
    }
    if (access.editRestrictors.length > 0) {
      const listed = await this.spaces.listedOn(caller.userId, access.editRestrictors, 'edit')
      if (listed.size !== access.editRestrictors.length) {
        return new Set([...held].filter((key) => !EDIT_GATED.has(key)))
      }
    }

    return held
  }

  /** Les projets dont la base de connaissances et les espaces autonomes que l'appelant lit : la base des listes d'espaces. */
  async readableSpaceScope(
    caller: AuthzCaller,
  ): Promise<{ projectIds: string[]; spaceIds: string[] }> {
    const { projects, spaces } = await this.snapshotOf(caller)
    const reads = (keys: ReadonlySet<PermissionKey>): boolean => keys.has('page.read')

    return {
      projectIds: [...projects]
        .filter(([, keys]) => keys.has('project.read') && reads(keys))
        .map(([id]) => id),
      spaceIds: [...spaces].filter(([, keys]) => reads(keys)).map(([id]) => id),
    }
  }

  /** Clés d'instance de l'appelant, triées : ce que l'interface en montre. */
  async instancePermissions(caller: AuthzCaller): Promise<PermissionKey[]> {
    return [...(await this.keysAt(caller))].sort()
  }

  private containerKeys(
    snapshot: Snapshot,
    spaceId: string,
    projectId: string | null,
  ): ReadonlySet<PermissionKey> | null {
    if (projectId !== null) {
      const held = snapshot.projects.get(projectId)

      return held?.has('project.read') === true && held.has('page.read') ? held : null
    }
    const held = snapshot.spaces.get(spaceId)

    return held?.has('page.read') === true ? held : null
  }

  private async spaceKeys(
    snapshot: Snapshot,
    resource: SpaceResource,
  ): Promise<ReadonlySet<PermissionKey> | null> {
    if (snapshot.projects.size === 0 && snapshot.spaces.size === 0) {
      return null
    }
    const projectId =
      resource.projectId === undefined
        ? (await this.spaces.containerOf(resource.spaceId))?.projectId
        : resource.projectId
    if (projectId === undefined) {
      return null
    }

    return this.containerKeys(snapshot, resource.spaceId, projectId)
  }

  /** Invalide tous les jeux de clés ; à appeler après la validation de toute écriture de rôle, d'accord ou de groupe. */
  async bumpVersion(): Promise<void> {
    await this.cache.bump()
    await this.notifyChanged()
  }

  /** Invalide les jeux de clés et supprime celui du compte ; à appeler quand son statut change. */
  async accountChanged(userId: string): Promise<void> {
    await this.cache.bump()
    await this.cache.forget(userId)
    await this.notifyChanged()
  }

  /**
   * Enregistre une réaction à tout changement de droits, appelée une fois les jeux de clés invalidés. Une réaction qui
   * échoue est consignée : un changement de droits ne dépend jamais de ce qui l'écoute.
   */
  onAccessChanged(listener: () => Promise<void>): void {
    this.listeners.push(listener)
  }

  private async notifyChanged(): Promise<void> {
    for (const listener of this.listeners) {
      try {
        await listener()
      } catch (error) {
        this.logger.error(
          `Réaction à un changement de droits impossible : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
        )
      }
    }
  }
}
