// -- Imports bibliothèques --
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { PlanningRefsRepo } from './issue-planning-refs.repo.js'
import { IssueRepo } from './issue.repo.js'
import { AuthzService } from '../authz/authz.service.js'
import { UserRepo } from '../identity/user.repo.js'
import { IssueTypeRepo } from '../workflow/issue-type.repo.js'

export type Ref = { id: string; name: string }

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/** Résout les références d'une écriture de ticket ; une référence inconnue du projet est une requête invalide. */
@Injectable()
export class IssueRefsService {
  constructor(
    private readonly users: UserRepo,
    private readonly authz: AuthzService,
    private readonly types: IssueTypeRepo,
    private readonly issues: IssueRepo,
    private readonly planning: PlanningRefsRepo,
  ) {}

  /** Un responsable est un compte actif qui lit le projet : sans cela, le ticket lui serait invisible. */
  assignee(projectId: string, userId: string): Promise<Ref> {
    return this.activeReader(projectId, userId)
  }

  /** Un compte actif qui lit le projet : le seul qu'on puisse désigner, mentionner ou faire observer un ticket. */
  async activeReader(projectId: string, userId: string): Promise<Ref> {
    const user = await this.users.findById(userId)
    if (user?.status !== 'active' || !(await this.authz.canReadProject(userId, projectId))) {
      throw invalid()
    }

    return { id: user.id, name: user.displayName }
  }

  async type(projectId: string, typeId: string): Promise<Ref> {
    const type = await this.types.find(projectId, typeId)
    if (type === null) {
      throw invalid()
    }

    return { id: type.id, name: type.name }
  }

  /** Vrai quand `typeId` est un type epic du projet ; un type inconnu est une requête invalide. */
  async isEpicType(projectId: string, typeId: string): Promise<boolean> {
    const type = await this.types.find(projectId, typeId)
    if (type === null) {
      throw invalid()
    }

    return type.isEpic
  }

  /** Le parent est désigné par son identifiant ; son nom d'historique est sa clé (`PROJ-12`). */
  async parent(projectId: string, parentId: string): Promise<Ref> {
    const parent = await this.issues.findById(projectId, parentId)
    if (parent === null) {
      throw invalid()
    }

    return { id: parent.id, name: parent.key }
  }

  async sprint(projectId: string, sprintId: string): Promise<Ref> {
    const sprint = await this.planning.sprint(projectId, sprintId)
    if (sprint === null) {
      throw invalid()
    }

    return sprint
  }

  async fixVersion(projectId: string, versionId: string): Promise<Ref> {
    const version = await this.planning.fixVersion(projectId, versionId)
    if (version === null) {
      throw invalid()
    }

    return version
  }
}
