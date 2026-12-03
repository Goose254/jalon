// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { WatcherRepo } from './watcher.repo.js'
import type { WatcherView } from './watcher.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { IssueRefsService } from '../issues/issue-refs.service.js'
import { IssueRepo } from '../issues/issue.repo.js'

/** Observateurs d'un ticket : tout lecteur du projet suit ou cesse de suivre ; en désigner un autre demande `issue.edit.any`. */
@Injectable()
export class WatcherService {
  constructor(
    private readonly watchers: WatcherRepo,
    private readonly issues: IssueRepo,
    private readonly refs: IssueRefsService,
    private readonly authz: AuthzService,
  ) {}

  async list(projectId: string, number: number): Promise<WatcherView[]> {
    return this.watchers.list(await this.issueId(projectId, number))
  }

  /** Ajoute `userId`, ou l'appelant sans lui ; sans effet quand le compte suit déjà. Rend le compte ajouté. */
  async add(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    userId: string | undefined,
  ): Promise<WatcherView> {
    const issueId = await this.issueId(projectId, number)
    const target = userId ?? caller.userId
    await this.assertMayChange(caller, projectId, target)
    const user = await this.refs.activeReader(projectId, target)
    await this.watchers.add(issueId, user.id)

    const view = (await this.watchers.list(issueId)).find((watcher) => watcher.id === user.id)

    return view ?? { id: user.id, displayName: user.name, avatar: { kind: 'initials' } }
  }

  /** Retire `userId`, sans effet quand le compte ne suit pas. */
  async remove(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    userId: string,
  ): Promise<void> {
    const issueId = await this.issueId(projectId, number)
    await this.assertMayChange(caller, projectId, userId)
    await this.watchers.remove(issueId, userId)
  }

  private async assertMayChange(
    caller: AuthzCaller,
    projectId: string,
    target: string,
  ): Promise<void> {
    if (target === caller.userId) {
      return
    }
    if (!(await this.authz.keysAt(caller, { projectId })).has('issue.edit.any')) {
      throw new ForbiddenException()
    }
  }

  private async issueId(projectId: string, number: number): Promise<string> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue.id
  }
}
