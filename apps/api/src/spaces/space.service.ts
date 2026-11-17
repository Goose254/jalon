// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { SpaceRepo } from './space.repo.js'
import type { NewSpace, SpaceChange, SpaceRow, SpaceView } from './space.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'

/** Espaces : création, liste bornée par les droits de l'appelant, lecture, réglages et archivage des espaces autonomes. */
@Injectable()
export class SpaceService {
  constructor(
    private readonly spaces: SpaceRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  /** Crée l'espace autonome ; son créateur en devient l'administrateur. */
  async create(caller: AuthzCaller, input: NewSpace): Promise<SpaceView> {
    const space = await this.spaces.createWithAdmin(input, caller.userId)
    if (space === null) {
      // La clé est commune aux projets et aux espaces : ce refus révèle qu'elle existe, mais la route n'est
      // ouverte qu'à qui peut créer des espaces.
      throw conflict('key_taken')
    }
    await this.authz.bumpVersion()
    await this.audit.record({
      actorId: caller.userId,
      action: 'space.create',
      targetType: 'space',
      targetId: space.id,
      data: { key: space.key, name: space.name },
    })

    return this.view(caller, space)
  }

  /** Les espaces que l'appelant lit, chacun avec ses clés ; jamais un indice des autres. */
  async list(caller: AuthzCaller, archived: boolean | undefined): Promise<SpaceView[]> {
    const rows = await this.spaces.listReadable(
      await this.authz.readableSpaceScope(caller),
      archived,
    )

    return Promise.all(rows.map((row) => this.view(caller, row)))
  }

  async get(caller: AuthzCaller, spaceId: string): Promise<SpaceView> {
    return this.view(caller, await this.require(spaceId))
  }

  async update(caller: AuthzCaller, spaceId: string, change: SpaceChange): Promise<SpaceView> {
    await this.requireStandalone(spaceId)
    const updated = await this.spaces.update(spaceId, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'space.update',
      targetType: 'space',
      targetId: spaceId,
      data: { fields: Object.keys(change).sort() },
    })

    return this.view(caller, updated)
  }

  /** Archive ou restaure ; sans effet (et sans événement) quand l'espace est déjà dans l'état demandé. */
  async setArchived(caller: AuthzCaller, spaceId: string, archived: boolean): Promise<SpaceView> {
    await this.requireStandalone(spaceId)
    if (await this.spaces.setArchived(spaceId, archived)) {
      // Les connexions d'édition ouvertes sur ses pages passent en lecture.
      await this.authz.bumpVersion()
      await this.audit.record({
        actorId: caller.userId,
        action: archived ? 'space.archive' : 'space.restore',
        targetType: 'space',
        targetId: spaceId,
      })
    }

    return this.get(caller, spaceId)
  }

  private async require(spaceId: string): Promise<SpaceRow> {
    const row = await this.spaces.findRow(spaceId)
    if (row === null) {
      throw new NotFoundException()
    }

    return row
  }

  /** Les réglages et l'archivage d'une base de connaissances suivent le projet : refusés ici. */
  private async requireStandalone(spaceId: string): Promise<void> {
    if ((await this.require(spaceId)).projectId !== null) {
      throw new ForbiddenException()
    }
  }

  private async view(caller: AuthzCaller, row: SpaceRow): Promise<SpaceView> {
    const keys = await this.authz.keysAt(caller, { spaceId: row.id, projectId: row.projectId })

    return { ...row, permissions: [...keys].sort() }
  }
}
