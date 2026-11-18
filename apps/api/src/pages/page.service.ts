// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common'

// -- Imports internes --
import { PageReadRepo } from './page-read.repo.js'
import { PageWriteRepo } from './page-write.repo.js'
import type { PageChild, PagePlacement, PageRow, PageTree, PageView } from './page.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageContentWriter } from '../collab/page-content-writer.js'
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
    input: { title: string; parentId: string | null; content?: PageDocument },
    placement: PagePlacement,
  ): Promise<PageView> {
    if (input.parentId !== null) {
      await this.assertOn(caller, 'page.create', input.parentId)
      await this.requireLive(input.parentId)
    }
    await this.assertAnchorVisible(caller, placement)
    await this.assertSpaceWritable(spaceId)
    const { content, ...page } = input
    const result = await this.writes.create(
      spaceId,
      { ...page, authorId: caller.userId },
      placement,
    )
    if (result.kind === 'invalid') {
      throw new BadRequestException('Requête invalide.')
    }
    await this.events.emit({
      name: 'page.created',
      pageId: result.id,
      actor: { kind: 'user', id: caller.userId },
    })
    if (content !== undefined) {
      await this.writer.applyContent(result.id, caller, content)
    }

    return this.get(caller, result.id)
  }

  async rename(caller: AuthzCaller, pageId: string, title: string): Promise<PageView> {
    await this.requireWritable(pageId)
    if (!(await this.writes.rename(pageId, title, caller.userId))) {
      throw new NotFoundException()
    }
    await this.events.emit({
      name: 'page.updated',
      pageId,
      actor: { kind: 'user', id: caller.userId },
    })

    return this.get(caller, pageId)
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

  /** La page qui sert de repère à une place doit être lisible : sinon elle répond comme une page inconnue. */
  async assertAnchorVisible(caller: AuthzCaller, placement: PagePlacement): Promise<void> {
    if ('before' in placement) {
      await this.assertOn(caller, 'page.read', placement.before)
    } else if ('after' in placement) {
      await this.assertOn(caller, 'page.read', placement.after)
    }
  }
}
