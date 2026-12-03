// -- Imports bibliothèques --
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { decodeActivityCursor, encodeActivityCursor } from './activity-cursor.js'
import { ActivityRepo } from './activity.repo.js'
import type { ActivityQuery } from './activity.schemas.js'
import type { ActivityPage } from './activity.types.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'

/**
 * Le flux d'activité d'un projet, ou de tous les projets que la personne lit. La lisibilité se juge à chaque lecture,
 * dans l'instantané des droits : ce qui n'est plus lisible disparaît du flux sans trace.
 */
@Injectable()
export class ActivityService {
  constructor(
    private readonly activity: ActivityRepo,
    private readonly authz: AuthzService,
  ) {}

  /** Le flux de `projectId` (la route a déjà vérifié que la personne le lit), ou de tous ses projets sans précision. */
  async feed(caller: AuthzCaller, query: ActivityQuery, projectId?: string): Promise<ActivityPage> {
    const cursor = query.cursor === undefined ? undefined : decodeActivityCursor(query.cursor)
    if (cursor === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const [readable, pages] = await Promise.all([
      this.authz.readableProjectIds(caller),
      this.authz.readableSpaceScope(caller),
    ])
    const projectIds =
      projectId === undefined ? readable : readable.filter((id) => id === projectId)
    const events = await this.activity.read(
      {
        projectIds,
        pageProjectIds: pages.projectIds.filter((id) => projectIds.includes(id)),
        userId: caller.userId,
      },
      { kinds: query.kinds, actorId: query.actorId },
      cursor,
      query.limit + 1,
    )
    const served = events.slice(0, query.limit)
    const last = events.length > query.limit ? served.at(-1) : undefined

    return {
      events: served,
      nextCursor:
        last === undefined ? null : encodeActivityCursor({ at: new Date(last.at), key: last.id }),
    }
  }
}
