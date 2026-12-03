// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'
import type { PageIcon, PageIconColor, PageKind } from '@jalon/shared'
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common'

// -- Imports internes --
import { PageReadRepo } from './page-read.repo.js'
import { PageWriteRepo } from './page-write.repo.js'
import type {
  ListingItem,
  ListingOrder,
  PageChild,
  PagePatch,
  PagePlacement,
  PageRow,
  PageTree,
  PageView,
} from './page.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageContentWriter } from '../collab/page-content-writer.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'

/** Pages : lecture de l'arbre, d'une page et de ses enfants, création et changement de titre. */
@Injectable()
export class PageService {
  constructor(
    private readonly reads: PageReadRepo,
    private readonly writes: PageWriteRepo,
    private readonly authz: AuthzService,
    private readonly writer: PageContentWriter,
    private readonly events: DomainEvents,
  ) {}

  /** L'arbre visible de l'espace, borné ; la garde a déjà établi que l'appelant lit l'espace. */
  tree(caller: AuthzCaller, spaceId: string): Promise<PageTree> {
    return this.reads.tree(spaceId, caller.userId)
  }

  /** Les pages visibles à la racine de l'espace. */
  roots(caller: AuthzCaller, spaceId: string): Promise<PageChild[]> {
    return this.reads.children(spaceId, null, caller.userId)
  }

  /** Les enfants visibles d'une page que l'appelant lit. */
  async children(caller: AuthzCaller, pageId: string): Promise<PageChild[]> {
    const page = await this.requireLive(pageId)

    return this.reads.children(page.spaceId, pageId, caller.userId)
  }

  async get(caller: AuthzCaller, pageId: string): Promise<PageView> {
    const page = await this.requireLive(pageId)
    const [keys, spaceKey, ancestors] = await Promise.all([
      this.authz.pageKeys(caller, { pageId }),
      this.reads.spaceKeyOf(page.spaceId),
      this.reads.ancestors(pageId),
    ])
    if (keys === null || spaceKey === null) {
      throw new NotFoundException()
    }

    return { ...page, spaceKey, ancestors, permissions: [...keys].sort() }
  }

  /**
   * Crée une page à la racine de l'espace ou sous un parent, vide ou avec son contenu de départ (écrit par le document
   * collaboratif). Sous un parent, l'appelant doit le lire et pouvoir y ajouter : un parent caché répond comme un
   * parent inconnu.
   */
  async create(
    caller: AuthzCaller,
    spaceId: string,
    input: {
      title: string
      parentId: string | null
      kind?: PageKind
      icon?: PageIcon | null
      iconColor?: PageIconColor | null
      content?: PageDocument
    },
    placement: PagePlacement,
  ): Promise<PageView> {
    if (input.parentId !== null) {
      await this.assertOn(caller, 'page.create', input.parentId)
      await this.requireLive(input.parentId)
    }
    await this.assertAnchorVisible(caller, placement)
    await this.assertSpaceWritable(spaceId)
    const { content, kind = 'page', icon = null, iconColor = null, ...page } = input
    const result = await this.writes.create(
      spaceId,
      { ...page, kind, icon, iconColor, authorId: caller.userId },
      placement,
      kind === 'page'
        ? (pageId) => ({ name: 'page.created', pageId, actor: { kind: 'user', id: caller.userId } })
        : undefined,
    )
    if (result.kind === 'invalid') {
      throw new BadRequestException('Requête invalide.')
    }
    if (content !== undefined) {
      await this.writer.applyContent(result.id, caller, content)
    }

    return this.get(caller, result.id)
  }

  /**
   * Change le titre, l'icône, la couleur ou le genre. Une page ne devient un dossier que vide (409 sinon) ; un
   * dossier redevient une page sans condition. Les dossiers n'émettent pas d'événement de page.
   */
  async update(caller: AuthzCaller, pageId: string, patch: PagePatch): Promise<PageView> {
    const page = await this.requireWritable(pageId)
    const { kind, ...fields } = patch
    if (kind === 'folder' && page.kind === 'page') {
      const outcome = await this.writes.convertToFolder(pageId, caller.userId)
      if (outcome === 'not_empty') {
        throw conflict('page_not_empty')
      }
      if (outcome === 'not_found') {
        throw new NotFoundException()
      }
      // Un dossier n'a pas de contenu à co-éditer : les connexions ouvertes sur la page sont réévaluées et fermées.
      await this.authz.bumpVersion()
    }
    const changes: PagePatch = kind === 'page' ? { ...fields, kind } : fields
    const event: DomainEvent | undefined =
      (kind ?? page.kind) === 'page'
        ? { name: 'page.updated', pageId, actor: { kind: 'user', id: caller.userId } }
        : undefined
    const written = Object.keys(changes).length > 0
    if (written && !(await this.writes.update(pageId, changes, caller.userId, event))) {
      throw new NotFoundException()
    }
    if (!written && event !== undefined) {
      await this.events.emit(event)
    }

    return this.get(caller, pageId)
  }

  /** La liste du contenu d'un dossier (ou de la racine de l'espace quand `pageId` est nul), bornée. */
  listing(
    caller: AuthzCaller,
    spaceId: string,
    parentId: string | null,
    limit: number,
    order?: ListingOrder,
  ): Promise<{ items: ListingItem[]; truncated: boolean }> {
    return this.reads.listing(spaceId, parentId, caller.userId, limit, order)
  }

  /** La page vivante qui a un contenu : un dossier répond 409 `page_is_folder`. */
  async requireDocument(pageId: string): Promise<PageRow> {
    return this.rejectFolder(await this.requireLive(pageId))
  }

  /** Comme `requireWritable`, pour une page qui a un contenu. */
  async requireWritableDocument(pageId: string): Promise<PageRow> {
    return this.rejectFolder(await this.requireWritable(pageId))
  }

  private rejectFolder(page: PageRow): PageRow {
    if (page.kind === 'folder') {
      throw conflict('page_is_folder')
    }

    return page
  }

  /** La page, ou 404 quand elle n'existe pas ou est archivée. */
  async requireLive(pageId: string): Promise<PageRow> {
    const page = await this.reads.findRow(pageId)
    if (page === null || page.archivedAt !== null) {
      throw new NotFoundException()
    }

    return page
  }

  /** La page vivante d'un espace qui n'est pas archivé : une écriture s'y fait ; un espace archivé répond 409. */
  async requireWritable(pageId: string): Promise<PageRow> {
    const page = await this.requireLive(pageId)
    await this.assertSpaceWritable(page.spaceId)

    return page
  }

  /** La clé de l'espace ; une page vivante a toujours un espace. */
  async spaceKey(spaceId: string): Promise<string> {
    return (await this.reads.spaceKeyOf(spaceId)) ?? ''
  }

  /** Un espace archivé (ou la base de connaissances d'un projet archivé) ne se modifie plus : 409. */
  async assertSpaceWritable(spaceId: string): Promise<void> {
    if (await this.reads.spaceArchived(spaceId)) {
      throw conflict('space_archived')
    }
  }

  /** Vérifie une clé de l'appelant sur une page : 404 si elle lui est cachée, 403 s'il la lit sans la clé. */
  async assertOn(
    caller: AuthzCaller,
    key: Parameters<AuthzService['checkPage']>[1],
    pageId: string,
  ): Promise<void> {
    switch (await this.authz.checkPage(caller, key, { pageId })) {
      case 'allow':
        return
      case 'hidden':
        throw new NotFoundException()
      default:
        throw new ForbiddenException()
    }
  }

  /**
   * Vérifie que l'appelant peut créer à cet endroit : sous un parent (lisible, vivant, avec le droit de créer), ou à la
   * racine de l'espace. Un espace ou un parent cachés répondent 404, un espace lu sans le droit de créer 403.
   */
  async assertCanCreateIn(
    caller: AuthzCaller,
    spaceId: string,
    parentId: string | null,
  ): Promise<void> {
    if (parentId !== null) {
      await this.assertOn(caller, 'page.create', parentId)
      await this.requireLive(parentId)

      return
    }
    switch (await this.authz.checkSpace(caller, 'page.create', { spaceId })) {
      case 'allow':
        return
      case 'hidden':
        throw new NotFoundException()
      default:
        throw new ForbiddenException()
    }
  }

  /** La page qui sert de repère à une place doit être lisible : sinon elle répond comme une page inconnue. */
  async assertAnchorVisible(caller: AuthzCaller, placement: PagePlacement): Promise<void> {
    if ('before' in placement) {
      await this.assertOn(caller, 'page.read', placement.before)
    } else if ('after' in placement) {
      await this.assertOn(caller, 'page.read', placement.after)
    }
  }
}
