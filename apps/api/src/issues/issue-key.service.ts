// -- Imports bibliothèques --
import { parseIssueKey } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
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
    private readonly authz: AuthzService,
  ) {}

  /** Une clé mal formée, un projet inconnu ou illisible et un numéro absent répondent tous 404, sans rien distinguer. */
  async resolve(caller: AuthzCaller, key: string): Promise<IssueView> {
    const parsed = parseIssueKey(key)
    const projectId = parsed === null ? null : await this.projects.findIdByKey(parsed.projectKey)
    if (
      parsed === null ||
      projectId === null ||
      !(await this.authz.can(caller, 'project.read', { projectId }))
    ) {
      throw new NotFoundException()
    }
    const issue = await this.issues.findByNumber(projectId, parsed.number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }
}
