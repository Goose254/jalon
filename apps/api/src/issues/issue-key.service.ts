// -- Imports bibliothèques --
import { parseIssueKey } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueRedirectRepo } from './issue-redirect.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { IssueView } from './issue.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { ProjectRepo } from '../projects/project.repo.js'

/** Résout une clé `PROJ-123` en ticket, pour les liens et la recherche. */
@Injectable()
export class IssueKeyService {
  constructor(
    private readonly projects: ProjectRepo,
    private readonly issues: IssueRepo,
    private readonly redirects: IssueRedirectRepo,
    private readonly authz: AuthzService,
  ) {}

  /**
   * Une clé mal formée, un projet inconnu ou illisible et un numéro absent répondent tous 404, sans rien distinguer.
   * Une ancienne clé d'un ticket déplacé le désigne pour qui lit son projet actuel, même sans lire l'ancien.
   */
  async resolve(caller: AuthzCaller, key: string): Promise<IssueView> {
    const parsed = parseIssueKey(key)
    const projectId = parsed === null ? null : await this.projects.findIdByKey(parsed.projectKey)
    if (parsed === null || projectId === null) {
      throw new NotFoundException()
    }
    if (await this.authz.can(caller, 'project.read', { projectId })) {
      const issue = await this.issues.findByNumber(projectId, parsed.number)
      if (issue !== null) {
        return issue
      }
    }
    const moved = await this.redirects.find(projectId, parsed.number)
    if (
      moved !== null &&
      (await this.authz.can(caller, 'project.read', { projectId: moved.projectId }))
    ) {
      const issue = await this.issues.findById(moved.projectId, moved.id)
      if (issue !== null) {
        return issue
      }
    }
    throw new NotFoundException()
  }
}
