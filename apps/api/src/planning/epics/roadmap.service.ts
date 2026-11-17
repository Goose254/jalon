// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { EpicRepo } from './epic.repo.js'
import type { RoadmapView } from './epic.types.js'
import { VersionRepo } from '../versions/version.repo.js'

/** La feuille de route : les epics avec leurs dates et leur avancement, et les versions pas encore archivées. */
@Injectable()
export class RoadmapService {
  constructor(
    private readonly epics: EpicRepo,
    private readonly versions: VersionRepo,
  ) {}

  async read(projectId: string): Promise<RoadmapView> {
    const [page, versions] = await Promise.all([
      this.epics.list(projectId),
      this.versions.listOpen(projectId),
    ])

    return { ...page, versions }
  }
}
