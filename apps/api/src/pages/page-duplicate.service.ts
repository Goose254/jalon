// -- Imports bibliothèques --
import { parsePageDocument, withImageIds } from '@jalon/editor'
import { BadRequestException, Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { PageDuplicateRepo } from './page-duplicate.repo.js'
import type { CopiableAttachment } from './page-duplicate.repo.js'
import { PageWriteRepo } from './page-write.repo.js'
import { PageService } from './page.service.js'
import type { PageView } from './page.types.js'
import { AttachmentMissingError, AttachmentStorage } from '../attachments/attachment-storage.js'
import type { StoredFile } from '../attachments/attachment-storage.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { PageContentWriter } from '../collab/page-content-writer.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'

/** Titre maximal d'une page, le même que celui de la création. */
const TITLE_MAX = 200

/**
 * Copie d'une page : même parent, juste après l'original, titre « Copie de ... », même icône. Le contenu passe par le
 * document collaboratif et les pièces jointes sont recopiées pour que les images s'affichent ; ni commentaires ni
 * versions ni restrictions propres ne suivent. La copie prend les restrictions de sa nouvelle place, comme toute page
 * créée à cet endroit.
 */
@Injectable()
export class PageDuplicateService {
  constructor(
    private readonly pages: PageService,
    private readonly writes: PageWriteRepo,
    private readonly copies: PageDuplicateRepo,
    private readonly storage: AttachmentStorage,
    private readonly writer: PageContentWriter,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: Pick<Env, 'ATTACHMENT_MAX_BYTES'>,
  ) {}

  /**
   * L'appelant lit la source (la garde de la route) et doit pouvoir créer à sa place : un parent illisible répond 404,
   * un parent lisible sans le droit de créer 403.
   */
  async duplicate(caller: AuthzCaller, pageId: string): Promise<PageView> {
    const source = await this.pages.requireWritableDocument(pageId)
    await this.pages.assertCanCreateIn(caller, source.spaceId, source.parentId)
    const created = await this.writes.create(
      source.spaceId,
      {
        title: `Copie de ${source.title}`.slice(0, TITLE_MAX),
        parentId: source.parentId,
        authorId: caller.userId,
        kind: 'page',
        icon: source.icon,
        iconColor: source.iconColor,
      },
      { after: pageId },
    )
    if (created.kind === 'invalid') {
      throw new BadRequestException('Requête invalide.')
    }
    const copiedKeys: string[] = []
    try {
      const ids = await this.copyAttachments(caller, pageId, created.id, copiedKeys)
      const parsed = parsePageDocument(source.content)
      if (parsed.ok) {
        await this.writer.applyContent(created.id, caller, withImageIds(parsed.document, ids), {
          silent: true,
        })
      }
    } catch (error) {
      await Promise.all(copiedKeys.map((key) => this.storage.remove(key)))
      await this.copies.discard(created.id)
      throw error
    }
    await this.events.emit({
      name: 'page.created',
      pageId: created.id,
      actor: { kind: 'user', id: caller.userId },
    })

    return this.pages.get(caller, created.id)
  }

  /** Recopie les fichiers et inscrit leurs lignes ; rend, pour chaque ancienne pièce jointe, l'identifiant de sa copie. */
  private async copyAttachments(
    caller: AuthzCaller,
    fromId: string,
    toId: string,
    copiedKeys: string[],
  ): Promise<Map<string, string>> {
    const ids = new Map<string, string>()
    const attachments: CopiableAttachment[] = await this.copies.attachmentsOf(fromId)
    for (const attachment of attachments) {
      let stored: StoredFile
      try {
        stored = await this.storage.save(
          await this.storage.open(attachment.storageKey),
          this.config.ATTACHMENT_MAX_BYTES,
        )
      } catch (error) {
        // Un fichier absent du stockage n'a pas de copie : ses images sont retirées de la page copiée.
        if (error instanceof AttachmentMissingError) {
          continue
        }
        throw error
      }
      copiedKeys.push(stored.key)
      ids.set(
        attachment.id,
        await this.copies.addAttachment(toId, caller.userId, {
          fileName: attachment.fileName,
          contentType: attachment.contentType,
          size: stored.size,
          sha256: stored.sha256,
          storageKey: stored.key,
        }),
      )
    }

    return ids
  }
}
