// -- Imports bibliothèques --
import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { cloneBody } from './clone-fields.js'
import type { CloneIssueBody, CopyOptions } from './clone.schemas.js'
import { AttachmentStorage } from '../../attachments/attachment-storage.js'
import { AttachmentRepo } from '../../attachments/attachment.repo.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { IssueRefsService } from '../../issues/issue-refs.service.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import { IssueService } from '../../issues/issue.service.js'
import type { IssueView } from '../../issues/issue.types.js'
import { keyOf, otherEnd, relationOf } from '../../links/link-view.js'
import { LinkRepo } from '../../links/link.repo.js'
import { WatcherRepo } from '../../watchers/watcher.repo.js'

/** Ce que la copie a reçu en plus du ticket, et ce qui n'a pas pu l'être. */
export type CloneResult = {
  issue: IssueView
  copied: { subtasks: number; links: number; attachments: number; watchers: number }
  skipped: { subtasks: number; links: number; attachments: number }
}

/**
 * Copie d'un ticket : la copie naît par la création ordinaire (droits, champs obligatoires, statut initial,
 * notifications), puis reçoit le lien « clone de » et les éléments que l'appelant a choisis. Jamais les commentaires
 * ni l'historique.
 */
@Injectable()
export class IssueCloneService {
  private readonly logger = new Logger(IssueCloneService.name)

  constructor(
    private readonly issues: IssueRepo,
    private readonly creation: IssueService,
    private readonly viewer: IssueViewerService,
    private readonly refs: IssueRefsService,
    private readonly links: LinkRepo,
    private readonly attachments: AttachmentRepo,
    private readonly watchers: WatcherRepo,
    private readonly storage: AttachmentStorage,
    private readonly authz: AuthzService,
  ) {}

  async clone(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: CloneIssueBody,
  ): Promise<CloneResult> {
    const source = await this.issues.findByNumber(projectId, number)
    const keys = await this.authz.keysAt(caller, { projectId })
    if (source === null || !keys.has('project.read')) {
      throw new NotFoundException()
    }
    const copy: CopyOptions = body.copy ?? {}
    if (copy.attachments === true && !keys.has('issue.attach')) {
      throw new ForbiddenException()
    }
    const created = await this.creation.create(
      caller,
      projectId,
      cloneBody(source, body.title, copy),
    )
    await this.linkClone(caller, created, source)
    const result: CloneResult = {
      issue: created,
      copied: { subtasks: 0, links: 0, attachments: 0, watchers: 0 },
      skipped: { subtasks: 0, links: 0, attachments: 0 },
    }
    if (copy.subtasks === true && !source.type.isSubtask) {
      await this.copySubtasks(caller, projectId, source, created, copy, result)
    }
    if (copy.links === true) {
      await this.copyLinks(caller, source, created, result)
    }
    if (copy.attachments === true) {
      await this.copyAttachments(caller, source, created, result)
    }
    if (copy.watchers === true) {
      await this.copyWatchers(projectId, source, created, result)
    }

    return { ...result, issue: await this.refreshed(caller, projectId, created) }
  }

  /** Le lien « clone de », de la copie vers l'original, avec sa ligne d'historique sur la copie. */
  private async linkClone(
    caller: AuthzCaller,
    created: IssueView,
    source: IssueView,
  ): Promise<void> {
    await this.links.create(
      { type: 'clones', sourceId: created.id, targetId: source.id, creatorId: caller.userId },
      {
        issueId: created.id,
        actorId: caller.userId,
        change: { before: null, after: { id: source.id, name: source.key, relation: 'clones' } },
      },
    )
  }

  private async copySubtasks(
    caller: AuthzCaller,
    projectId: string,
    source: IssueView,
    created: IssueView,
    copy: CopyOptions,
    result: CloneResult,
  ): Promise<void> {
    const children = await this.issues.subtasks(projectId, source.id)
    for (const child of children) {
      try {
        await this.creation.create(
          caller,
          projectId,
          cloneBody(child, child.title, copy, created.id),
        )
        result.copied.subtasks += 1
      } catch (error) {
        this.logger.warn(
          `Sous-tâche non copiée : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
        )
        result.skipped.subtasks += 1
      }
    }
  }

  /** Les liens de l'original, repris sur la copie ; ceux qui mènent à un projet que l'appelant ne lit pas sont écartés. */
  private async copyLinks(
    caller: AuthzCaller,
    source: IssueView,
    created: IssueView,
    result: CloneResult,
  ): Promise<void> {
    const readable = new Map<string, boolean>()
    for (const link of await this.links.list(source.id)) {
      if (link.type === 'clones' && link.sourceId === created.id) {
        continue
      }
      const other = otherEnd(link, source.id)
      if (!readable.has(other.projectId)) {
        readable.set(
          other.projectId,
          await this.authz.can(caller, 'project.read', { projectId: other.projectId }),
        )
      }
      if (readable.get(other.projectId) !== true) {
        result.skipped.links += 1
        continue
      }
      const outgoing = link.sourceId === source.id
      const made = await this.links.create(
        {
          type: link.type,
          sourceId: outgoing ? created.id : other.id,
          targetId: outgoing ? other.id : created.id,
          creatorId: caller.userId,
        },
        {
          issueId: created.id,
          actorId: caller.userId,
          change: {
            before: null,
            after: { id: other.id, name: keyOf(other), relation: relationOf(link.type, outgoing) },
          },
        },
      )
      result.copied.links += made === null ? 0 : 1
    }
  }

  /** Chaque fichier est recopié dans le stockage sous une clé neuve : la copie ne partage jamais celui de l'original. */
  private async copyAttachments(
    caller: AuthzCaller,
    source: IssueView,
    created: IssueView,
    result: CloneResult,
  ): Promise<void> {
    for (const attachment of await this.attachments.listRecords(source.id)) {
      let key: string | null = null
      try {
        const stored = await this.storage.save(
          await this.storage.open(attachment.storageKey),
          attachment.size,
        )
        key = stored.key
        const added = await this.attachments.create(created.id, caller.userId, {
          fileName: attachment.fileName,
          contentType: attachment.contentType,
          size: stored.size,
          sha256: stored.sha256,
          storageKey: stored.key,
        })
        if (added === null) {
          await this.storage.remove(stored.key)
          result.skipped.attachments += 1
        } else {
          result.copied.attachments += 1
        }
      } catch (error) {
        if (key !== null) {
          await this.storage.remove(key)
        }
        this.logger.warn(
          `Pièce jointe non copiée : ${error instanceof Error ? error.message : 'erreur inattendue'}`,
        )
        result.skipped.attachments += 1
      }
    }
  }

  /** Les observateurs de l'original qui sont encore des comptes actifs lisant le projet. */
  private async copyWatchers(
    projectId: string,
    source: IssueView,
    created: IssueView,
    result: CloneResult,
  ): Promise<void> {
    for (const watcher of await this.watchers.list(source.id)) {
      try {
        await this.refs.activeReader(projectId, watcher.id)
        await this.watchers.add(created.id, watcher.id)
        result.copied.watchers += 1
      } catch {
        // Un compte désactivé ou sans accès ne suit pas la copie.
      }
    }
  }

  private async refreshed(
    caller: AuthzCaller,
    projectId: string,
    created: IssueView,
  ): Promise<IssueView> {
    const current = await this.issues.findById(projectId, created.id)

    return this.viewer.mark(caller.userId, current ?? created)
  }
}
