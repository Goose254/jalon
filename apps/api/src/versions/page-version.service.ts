// -- Imports bibliothèques --
import { parsePageDocument } from '@jalon/editor'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { PageVersionRepo } from './page-version.repo.js'
import type {
  VersionCreated,
  VersionDetail,
  VersionPage,
  VersionSummary,
} from './page-version.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageContentWriter } from '../collab/page-content-writer.js'
import { PageVersionWriter } from '../collab/page-version-writer.js'
import { PageService } from '../pages/page.service.js'
import type { PageView } from '../pages/page.types.js'

/** Historique d'une page : lecture, version sur demande, nom, et reprise d'une ancienne version. */
@Injectable()
export class PageVersionService {
  constructor(
    private readonly versions: PageVersionRepo,
    private readonly pages: PageService,
    private readonly snapshots: PageVersionWriter,
    private readonly writer: PageContentWriter,
    private readonly audit: AuditService,
  ) {}

  /** De la plus récente à la plus ancienne ; `nextCursor` est le numéro de la dernière version servie quand il en reste. */
  async list(pageId: string, cursor: number | undefined, limit: number): Promise<VersionPage> {
    await this.pages.requireDocument(pageId)
    const rows = await this.versions.list(pageId, cursor, limit + 1)
    const versions = rows.slice(0, limit)
    const last = versions.at(-1)

    return {
      versions,
      nextCursor: rows.length > limit && last !== undefined ? String(last.sequence) : null,
    }
  }

  async read(pageId: string, versionId: string): Promise<VersionDetail> {
    await this.pages.requireDocument(pageId)

    return this.require(await this.versions.find(pageId, versionId))
  }

  /**
   * Prend une version de l'état courant, enregistrements en attente compris. Quand rien n'a changé depuis la dernière
   * version, aucune n'est créée : le nom éventuel va sur la dernière.
   */
  async create(caller: AuthzCaller, pageId: string, label: string | null): Promise<VersionCreated> {
    await this.pages.requireWritableDocument(pageId)
    const outcome = await this.snapshots.snapshot(pageId, {
      origin: 'manual',
      label,
      authorId: caller.userId,
    })
    if (outcome === null) {
      throw new NotFoundException()
    }

    return {
      version: this.require(await this.versions.summary(pageId, outcome.id)),
      created: outcome.created,
    }
  }

  async setLabel(pageId: string, versionId: string, label: string | null): Promise<VersionSummary> {
    await this.pages.requireWritableDocument(pageId)

    return this.require(await this.versions.setLabel(pageId, versionId, label))
  }

  /**
   * Reprend une version : l'état courant est d'abord gardé comme version « avant reprise », puis l'ancien contenu
   * s'applique comme une modification de plus par le document collaboratif, que les éditeurs ouverts reçoivent. Une
   * image dont la pièce jointe n'existe plus est retirée.
   */
  async restore(caller: AuthzCaller, pageId: string, versionId: string): Promise<PageView> {
    await this.pages.requireWritableDocument(pageId)
    const version = this.require(await this.versions.find(pageId, versionId))
    const parsed = parsePageDocument(version.content)
    if (!parsed.ok) {
      throw conflict('version_invalid')
    }
    const before = await this.snapshots.snapshot(pageId, {
      origin: 'restore',
      label: null,
      authorId: caller.userId,
    })
    if (before === null) {
      throw new NotFoundException()
    }
    await this.writer.applyContent(pageId, caller, parsed.document, {
      silent: true,
      sanitize: true,
      announceRestore: true,
    })
    await this.audit.record({
      actorId: caller.userId,
      action: 'page.version_restore',
      targetType: 'page',
      targetId: pageId,
      data: { versionId, sequence: version.sequence, beforeVersionId: before.id },
    })

    return this.pages.get(caller, pageId)
  }

  private require<T>(value: T | null): T {
    if (value === null) {
      throw new NotFoundException()
    }

    return value
  }
}
