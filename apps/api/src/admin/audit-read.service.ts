// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { encodeCursor } from '../audit/audit-cursor.js'
import { AuditRepo } from '../audit/audit.repo.js'
import type { AuditPage, AuditQuery } from '../audit/audit.types.js'
import { UserService } from '../identity/user.service.js'

/** Lecture du journal pour l'administration : les auteurs sont résolus à la lecture, le journal n'a pas de clé étrangère. */
@Injectable()
export class AuditReadService {
  constructor(
    private readonly repo: AuditRepo,
    private readonly users: UserService,
  ) {}

  /** Une page du journal, la plus récente d'abord ; `nextCursor` est `null` après la dernière. */
  async list(query: AuditQuery): Promise<AuditPage> {
    const rows = await this.repo.list({ ...query, limit: query.limit + 1 })
    const page = rows.slice(0, query.limit)
    const last = page.at(-1)
    const actorIds = [
      ...new Set(page.flatMap((row) => (row.actorId === null ? [] : [row.actorId]))),
    ]
    const actors = new Map(
      (actorIds.length === 0 ? [] : await this.users.findByIds(actorIds)).map((user) => [
        user.id,
        user,
      ]),
    )

    return {
      events: page.map(({ actorId, ...row }) => ({
        ...row,
        actor: actorId === null ? null : (actors.get(actorId) ?? null),
      })),
      nextCursor: rows.length > query.limit && last !== undefined ? encodeCursor(last) : null,
    }
  }
}
