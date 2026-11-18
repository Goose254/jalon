// -- Imports bibliothèques --
import { isProjectKey, parseIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { ProjectRepo } from './project.repo.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Désigne un projet par son identifiant ou sa clé (`PROJ`), ou par la clé d'un de ses tickets (`PROJ-12`). */
@Injectable()
export class ProjectRefService {
  constructor(private readonly projects: ProjectRepo) {}

  /** L'identifiant du projet, ou `null` quand la référence ne désigne aucun projet. Aucun droit n'est jugé ici. */
  async projectOf(ref: string): Promise<string | null> {
    if (UUID.test(ref)) {
      return ref.toLowerCase()
    }
    const key = ref.toUpperCase()

    return isProjectKey(key) ? this.projects.findIdByKey(key) : null
  }

  /** L'identifiant du projet d'un ticket désigné par sa clé, ou `null` pour une clé mal formée ou un projet inconnu. */
  async projectOfTicket(ref: string): Promise<string | null> {
    const parsed = parseIssueKey(ref.toUpperCase())

    return parsed === null ? null : this.projects.findIdByKey(parsed.projectKey)
  }
}
