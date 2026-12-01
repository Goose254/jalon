// -- Imports bibliothèques --
import { isProjectKey, parseIssueKey } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import type { Decision } from '../../authz/authz.types.js'
import { ProjectRepo } from '../../projects/project.repo.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Le verdict de l'évaluateur en réponse : une ressource cachée est inconnue (404), une clé manquante est refusée (403). */
export const enforce = (decision: Decision): void => {
  if (decision === 'hidden') {
    throw new NotFoundException()
  }
  if (decision === 'forbidden') {
    throw new ForbiddenException()
  }
}

/**
 * Désigne un projet ou un ticket par sa clé lisible (`PROJ`, `PROJ-12`) ou par son identifiant, puis décide du droit
 * avec l'évaluateur commun : un projet qui n'existe pas et un projet que le jeton ne lit pas répondent pareil.
 */
@Injectable()
export class V1Access {
  constructor(
    private readonly authz: AuthzService,
    private readonly projects: ProjectRepo,
  ) {}

  /** L'identifiant du projet que `ref` désigne, une fois établi que l'appelant y tient `key`. */
  async project(caller: AuthzCaller, ref: string, key: PermissionKey): Promise<string> {
    const projectId = UUID.test(ref)
      ? ref
      : isProjectKey(ref.toUpperCase())
        ? await this.projects.findIdByKey(ref.toUpperCase())
        : null
    if (projectId === null) {
      throw new NotFoundException()
    }
    enforce(await this.authz.check(caller, key, { projectId }))

    return projectId
  }

  /** Le projet et le numéro du ticket que la clé `PROJ-12` désigne, une fois établi que l'appelant y tient `key`. */
  async ticket(
    caller: AuthzCaller,
    ref: string,
    key: PermissionKey,
  ): Promise<{ projectId: string; number: number }> {
    const parsed = parseIssueKey(ref.toUpperCase())
    if (parsed === null) {
      throw new NotFoundException()
    }

    return { projectId: await this.project(caller, parsed.projectKey, key), number: parsed.number }
  }

  /** Identifiants des projets que `refs` désigne (identifiants ou clés) ; une clé inconnue est ignorée. */
  async projectIds(refs: string | string[] | undefined): Promise<string[] | undefined> {
    if (refs === undefined) {
      return undefined
    }
    const ids: string[] = []
    for (const ref of Array.isArray(refs) ? refs : [refs]) {
      const id = UUID.test(ref) ? ref : await this.projects.findIdByKey(ref.toUpperCase())
      if (id !== null) {
        ids.push(id)
      }
    }

    return ids
  }
}
