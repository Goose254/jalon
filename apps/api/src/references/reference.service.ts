// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { ReferenceRepo } from './reference.repo.js'
import type { ReferenceItem } from './reference.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { IssueRepo } from '../issues/issue.repo.js'

/**
 * Références entre pages et tickets : ce qu'une page cite, ce qui la cite, les pages qui citent un ticket, et la
 * résolution en lot des titres. Tout ce qui est servi est lisible par l'appelant ; le reste est absent, sans trace.
 */
@Injectable()
export class ReferenceService {
  constructor(
    private readonly repo: ReferenceRepo,
    private readonly authz: AuthzService,
    private readonly issues: IssueRepo,
  ) {}

  /** Ce que la page cite : les pages et les tickets lisibles. */
  references(caller: AuthzCaller, pageId: string): Promise<ReferenceItem[]> {
    return this.linked(caller, 'source', pageId)
  }

  /** Ce qui cite la page : les pages et les tickets lisibles. */
  mentionedIn(caller: AuthzCaller, pageId: string): Promise<ReferenceItem[]> {
    return this.linked(caller, 'target', pageId)
  }

  /** Les pages lisibles qui citent le ticket. */
  async pagesMentioning(
    caller: AuthzCaller,
    projectId: string,
    number: number,
  ): Promise<ReferenceItem[]> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return this.repo.linkedPages(
      'target',
      { kind: 'issue', id: issue.id },
      await this.authz.readableSpaceScope(caller),
      caller.userId,
    )
  }

  /** Les pages lisibles que le ticket cite, dans sa description ou ses commentaires. */
  async pagesCitedBy(
    caller: AuthzCaller,
    projectId: string,
    number: number,
  ): Promise<ReferenceItem[]> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return this.repo.linkedPages(
      'source',
      { kind: 'issue', id: issue.id },
      await this.authz.readableSpaceScope(caller),
      caller.userId,
    )
  }

  /** Titre et adresse des pages et des tickets lisibles parmi ces identifiants et clés ; rien pour les autres. */
  async resolve(
    caller: AuthzCaller,
    ids: readonly string[],
    keys: readonly string[],
  ): Promise<ReferenceItem[]> {
    const [scope, projectIds] = await Promise.all([
      this.authz.readableSpaceScope(caller),
      this.authz.readableProjectIds(caller),
    ])
    const [pages, issues] = await Promise.all([
      this.repo.resolvePages(ids, scope, caller.userId),
      this.repo.resolveIssues(ids, keys, projectIds),
    ])

    return [...pages, ...issues]
  }

  private async linked(
    caller: AuthzCaller,
    fixedSide: 'source' | 'target',
    pageId: string,
  ): Promise<ReferenceItem[]> {
    const fixed = { kind: 'page' as const, id: pageId }
    const [scope, projectIds] = await Promise.all([
      this.authz.readableSpaceScope(caller),
      this.authz.readableProjectIds(caller),
    ])
    const [pages, issues] = await Promise.all([
      this.repo.linkedPages(fixedSide, fixed, scope, caller.userId),
      this.repo.linkedIssues(fixedSide, fixed, projectIds),
    ])

    return [...pages, ...issues]
  }
}
