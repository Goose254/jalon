// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { ReleaseSyncRepo } from './release-sync.repo.js'
import { versionNameVariants } from './version-names.js'
import { AuditService } from '../../audit/audit.service.js'
import { Refusal } from '../../planning/shared/refusal.js'
import { VersionReleaseHooks } from '../../planning/versions/version-release.hooks.js'
import type { VersionReleasedEvent } from '../../planning/versions/version-release.hooks.js'
import { VersionRepo } from '../../planning/versions/version.repo.js'
import { GitlabRequestError } from '../client/gitlab-errors.js'
import { GitlabClients } from '../connections/gitlab-clients.service.js'
import type { EventContext } from '../events/event-types.js'
import { LinkRepo } from '../links/link.repo.js'

const day = (date: Date): string => date.toISOString().slice(0, 10)

/**
 * Synchronisation des livraisons, par lien et facultative. Dans le sens entrant, une publication ou une étiquette dont le
 * nom est celui d'une version à livrer (avec ou sans `v` initial) livre cette version en gardant ses tickets non
 * terminés. Dans le sens sortant, livrer une version crée la publication GitLab quand l'étiquette de ce nom existe.
 */
@Injectable()
export class ReleaseSyncService implements OnModuleInit {
  private readonly logger = new Logger(ReleaseSyncService.name)

  constructor(
    private readonly repo: ReleaseSyncRepo,
    private readonly versions: VersionRepo,
    private readonly hooks: VersionReleaseHooks,
    private readonly links: LinkRepo,
    private readonly clients: GitlabClients,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.hooks.on((event) => this.toGitlab(event))
    this.hooks.onSync(async (projectId) =>
      (await this.links.enabledByProject(projectId)).some((link) => link.syncReleasesOut),
    )
  }

  /** Une publication ou une étiquette de GitLab livre la version du même nom, si le lien le demande. */
  async fromGitlab(context: EventContext, name: string, releasedAt: Date | null): Promise<void> {
    if (!context.link.syncReleasesIn) {
      return
    }
    const version = await this.repo.unreleasedVersion(
      context.link.projectId,
      versionNameVariants(name),
    )
    if (version === null) {
      return
    }
    try {
      await this.versions.release(context.link.projectId, null, version.id, {
        unfinished: 'keep',
        releaseDate: day(releasedAt ?? context.at),
      })
    } catch (error) {
      // Une version livrée entre-temps n'est pas une erreur.
      if (!(error instanceof Refusal)) {
        throw error
      }
    }
  }

  /** Crée la publication GitLab des liens qui le demandent, quand l'étiquette de la version y existe. */
  private async toGitlab(event: VersionReleasedEvent): Promise<void> {
    for (const link of await this.links.enabledByProject(event.projectId)) {
      if (!link.syncReleasesOut) {
        continue
      }
      const client = this.clients.forConnection(link.connection)
      const tag = await this.existingTag(client, link.gitlabProjectId, event.name)
      if (tag === null) {
        continue
      }
      try {
        await client.createRelease(link.gitlabProjectId, {
          tag,
          name: event.name,
          description: `Version ${event.name} livrée depuis Jalon.`,
          releasedAt:
            event.releaseDate === null ? new Date() : new Date(`${event.releaseDate}T00:00:00Z`),
        })
      } catch (error) {
        // Une publication déjà là (409) est l'état voulu.
        if (!(error instanceof GitlabRequestError && error.failure === 'conflict')) {
          this.logger.warn(`Release not created on link ${link.id}`)
          continue
        }
      }
      await this.audit.record({
        actorId: null,
        action: 'gitlab.release_created',
        targetType: 'gitlab_link',
        targetId: link.id,
        data: { versionId: event.versionId, tag },
      })
    }
  }

  private async existingTag(
    client: ReturnType<GitlabClients['forConnection']>,
    project: number,
    name: string,
  ): Promise<string | null> {
    for (const candidate of versionNameVariants(name)) {
      try {
        return (await client.tag(project, candidate)).name
      } catch (error) {
        if (!(error instanceof GitlabRequestError && error.failure === 'not_found')) {
          throw error
        }
      }
    }

    return null
  }
}
