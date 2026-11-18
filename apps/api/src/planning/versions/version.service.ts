// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { VersionIssuesRepo } from './version-issues.repo.js'
import type { VersionIssuePage } from './version-issues.repo.js'
import { VersionReleaseHooks } from './version-release.hooks.js'
import { VersionRepo } from './version.repo.js'
import type { CreateVersionBody, ReleaseVersionBody, UpdateVersionBody } from './version.schemas.js'
import type { VersionSummary, VersionView } from './version.types.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { DomainEvents } from '../../domain-events/domain-events.service.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { guarded } from '../shared/refusal.js'

/** Versions d'un projet. Les routes ont déjà établi que l'appelant lit le projet et tient la clé de l'action. */
@Injectable()
export class VersionService {
  constructor(
    private readonly versions: VersionRepo,
    private readonly tickets: VersionIssuesRepo,
    private readonly viewer: IssueViewerService,
    private readonly hooks: VersionReleaseHooks,
    private readonly events: DomainEvents,
  ) {}

  async list(projectId: string): Promise<{ versions: VersionView[] }> {
    return { versions: await this.versions.list(projectId) }
  }

  create(caller: AuthzCaller, projectId: string, body: CreateVersionBody): Promise<VersionView> {
    return guarded(() => this.versions.create(projectId, caller.userId, body))
  }

  update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateVersionBody,
  ): Promise<VersionView> {
    return guarded(() => this.versions.update(projectId, caller.userId, id, body))
  }

  async release(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: ReleaseVersionBody,
  ): Promise<VersionView> {
    const released = await guarded(() => this.versions.release(projectId, caller.userId, id, body))
    await this.hooks.notify({
      projectId,
      versionId: released.id,
      name: released.name,
      releaseDate: released.releaseDate,
    })
    await this.events.emit({
      name: 'version.released',
      projectId,
      actor: { kind: 'user', id: caller.userId },
      version: { id: released.id, name: released.name, releasedAt: released.releaseDate },
    })

    return released
  }

  archive(caller: AuthzCaller, projectId: string, id: string): Promise<VersionView> {
    return guarded(() => this.versions.archive(projectId, caller.userId, id))
  }

  remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    return guarded(() => this.versions.remove(projectId, caller.userId, id))
  }

  /** Les tickets de la version, par pages dans l'ordre du rang. */
  async issues(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<VersionIssuePage> {
    await this.require(projectId, id)
    const page = await this.tickets.page(projectId, id, cursor, limit)
    if (page === null) {
      throw new BadRequestException('Requête invalide.')
    }

    return { ...page, issues: await this.viewer.markAll(caller.userId, page.issues) }
  }

  /** Le résumé de livraison : les tickets de la version groupés par type, avec leur statut. */
  async summary(projectId: string, id: string): Promise<VersionSummary> {
    const version = await this.require(projectId, id)

    return {
      version,
      groups: await this.tickets.summary(projectId, id),
      gitlabReleaseSync: await this.hooks.publishes(projectId),
    }
  }

  private async require(projectId: string, id: string): Promise<VersionView> {
    const version = await this.versions.find(projectId, id)
    if (version === null) {
      throw new NotFoundException()
    }

    return version
  }
}
