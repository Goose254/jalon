// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { ProjectPeopleRepo } from './project-people.repo.js'
import type { PersonRow } from './project-people.repo.js'
import { AuthzService } from '../authz/authz.service.js'

/** Nombre maximal de personnes servies. */
export const PEOPLE_MAX = 50

/** Minuscules sans accents : la comparaison du filtre ne distingue ni la casse ni les accents. */
const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const collator = new Intl.Collator('fr', { sensitivity: 'base' })

/** Personnes qu'on peut désigner sur un projet : celles qu'accepte la vérification du responsable et des mentions. */
@Injectable()
export class ProjectPeopleService {
  constructor(
    private readonly people: ProjectPeopleRepo,
    private readonly authz: AuthzService,
  ) {}

  async list(projectId: string, q: string | undefined): Promise<PersonRow[]> {
    const needle = q === undefined ? '' : fold(q)
    const candidates = (await this.people.granteesOf(projectId))
      .filter((person) => fold(person.displayName).includes(needle))
      .sort((a, b) => collator.compare(a.displayName, b.displayName) || a.id.localeCompare(b.id))
    const found: PersonRow[] = []
    for (
      let start = 0;
      start < candidates.length && found.length < PEOPLE_MAX;
      start += PEOPLE_MAX
    ) {
      const batch = candidates.slice(start, start + PEOPLE_MAX)
      const reads = await Promise.all(
        batch.map((person) => this.authz.canReadProject(person.id, projectId)),
      )
      found.push(...batch.filter((_person, index) => reads[index]))
    }

    return found.slice(0, PEOPLE_MAX)
  }
}
