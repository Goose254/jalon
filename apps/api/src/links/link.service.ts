// -- Imports bibliothèques --
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { keyOf, otherEnd, relationOf, toLinkView } from './link-view.js'
import { LinkRepo } from './link.repo.js'
import type { LinkHistory } from './link.repo.js'
import type { CreateLinkBody } from './link.schemas.js'
import type { LinkRow, LinkView } from './link.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { mayEdit } from '../issues/issue-access.js'
import { IssueKeyService } from '../issues/issue-key.service.js'
import { IssueRepo } from '../issues/issue.repo.js'
import type { IssueView } from '../issues/issue.types.js'

/** Liens d'un ticket : lecture, création et suppression par qui peut modifier le ticket. */
@Injectable()
export class LinkService {
  constructor(
    private readonly links: LinkRepo,
    private readonly issues: IssueRepo,
    private readonly keys: IssueKeyService,
    private readonly authz: AuthzService,
  ) {}

  async list(caller: AuthzCaller, projectId: string, number: number): Promise<LinkView[]> {
    const issue = await this.issue(projectId, number)

    return this.views(caller, issue.id, await this.links.list(issue.id))
  }

  /**
   * Relie ce ticket (côté source) au ticket désigné par sa clé. Une clé inconnue ou d'un projet que l'appelant ne lit
   * pas, et un lien d'un ticket avec lui-même, sont une requête invalide ; un lien déjà là est un conflit.
   */
  async create(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    body: CreateLinkBody,
  ): Promise<LinkView> {
    const issue = await this.issue(projectId, number)
    await this.assertMayEdit(caller, projectId, issue)
    const target = await this.target(caller, body.targetKey)
    if (target.id === issue.id) {
      throw new BadRequestException('Requête invalide.')
    }
    const history: LinkHistory = {
      issueId: issue.id,
      actorId: caller.userId,
      change: {
        before: null,
        after: { id: target.id, name: target.key, relation: relationOf(body.type, true) },
      },
    }
    const created = await this.links.create(
      { type: body.type, sourceId: issue.id, targetId: target.id, creatorId: caller.userId },
      history,
    )
    if (created === null) {
      throw conflict('link_exists')
    }

    return toLinkView(created, issue.id, () => true)
  }

  async remove(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    linkId: string,
  ): Promise<void> {
    const issue = await this.issue(projectId, number)
    const link = await this.links.find(issue.id, linkId)
    if (link === null) {
      throw new NotFoundException()
    }
    await this.assertMayEdit(caller, projectId, issue)
    const other = otherEnd(link, issue.id)
    const history: LinkHistory = {
      issueId: issue.id,
      actorId: caller.userId,
      change: {
        before: {
          id: other.id,
          name: keyOf(other),
          relation: relationOf(link.type, link.sourceId === issue.id),
        },
        after: null,
      },
    }
    if (!(await this.links.remove(link.id, history))) {
      throw new NotFoundException()
    }
  }

  /** Les liens vus de `issueId`, la lisibilité de chaque projet voisin étant décidée une fois. */
  private async views(
    caller: AuthzCaller,
    issueId: string,
    rows: readonly LinkRow[],
  ): Promise<LinkView[]> {
    const projectIds = new Set(rows.map((row) => otherEnd(row, issueId).projectId))
    const readable = new Set<string>()
    for (const projectId of projectIds) {
      if (await this.authz.can(caller, 'project.read', { projectId })) {
        readable.add(projectId)
      }
    }

    return rows.map((row) => toLinkView(row, issueId, (id) => readable.has(id)))
  }

  private async assertMayEdit(
    caller: AuthzCaller,
    projectId: string,
    issue: IssueView,
  ): Promise<void> {
    if (!mayEdit(await this.authz.keysAt(caller, { projectId }), caller.userId, issue)) {
      throw new ForbiddenException()
    }
    if (issue.archivedAt !== null) {
      throw conflict('issue_archived')
    }
  }

  /** Le ticket visé : introuvable ou illisible, il n'existe pas pour l'appelant. */
  private async target(caller: AuthzCaller, key: string): Promise<IssueView> {
    try {
      return await this.keys.resolve(caller, key)
    } catch (error) {
      throw error instanceof NotFoundException
        ? new BadRequestException('Requête invalide.')
        : error
    }
  }

  private async issue(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }
}
