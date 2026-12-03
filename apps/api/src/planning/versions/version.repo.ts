// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { listVersionViews, loadVersionView } from './version-view.repo.js'
import type { CreateVersionBody, ReleaseVersionBody, UpdateVersionBody } from './version.schemas.js'
import type { VersionView } from './version.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { toDate } from '../../issues/issue-data.repo.js'
import { OutboxWriter } from '../../outbox/outbox-writer.repo.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { recordPlanning } from '../shared/planning-audit.repo.js'
import { today } from '../shared/planning-date.js'
import { Refusal } from '../shared/refusal.js'
import { moveTickets } from '../shared/ticket-history.repo.js'

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'

/** Un nom déjà pris dans le projet (à la casse près) est un conflit ; toute autre erreur remonte. */
const nameTaken = (error: unknown): unknown =>
  isUniqueViolation(error) ? new Refusal('name_taken') : error

/** Versions d'un projet : lecture, réglages, livraison, archivage et suppression. Toute écriture se fait sous le verrou du projet. */
@Injectable()
export class VersionRepo {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  list(projectId: string): Promise<VersionView[]> {
    return listVersionViews(this.prisma, projectId)
  }

  /** Les versions pas encore archivées : celles que la feuille de route montre. */
  listOpen(projectId: string): Promise<VersionView[]> {
    return listVersionViews(this.prisma, projectId, ['unreleased', 'released'])
  }

  find(projectId: string, id: string): Promise<VersionView | null> {
    return loadVersionView(this.prisma, projectId, id)
  }

  async create(projectId: string, actorId: string, body: CreateVersionBody): Promise<VersionView> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const created = await tx.version.create({
          data: {
            projectId,
            name: body.name,
            nameKey: body.name.toLowerCase(),
            description: body.description ?? '',
            ...(body.startDate == null ? {} : { startDate: toDate(body.startDate) }),
            ...(body.releaseDate == null ? {} : { releaseDate: toDate(body.releaseDate) }),
          },
          select: { id: true },
        })
        await recordPlanning(tx, actorId, 'version.create', 'version', created.id, {
          projectId,
          name: body.name,
        })

        return (await loadVersionView(tx, projectId, created.id)) as VersionView
      })
    } catch (error) {
      throw nameTaken(error)
    }
  }

  async update(
    projectId: string,
    actorId: string,
    id: string,
    body: UpdateVersionBody,
  ): Promise<VersionView> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockProject(tx, projectId)
        const version = await tx.version.findFirst({ where: { id, projectId } })
        if (version === null) {
          throw new Refusal('not_found')
        }
        if (version.state === 'archived') {
          throw new Refusal('version_state')
        }
        await tx.version.update({
          where: { id },
          data: {
            ...(body.name === undefined
              ? {}
              : { name: body.name, nameKey: body.name.toLowerCase() }),
            ...(body.description === undefined ? {} : { description: body.description }),
            ...(body.startDate === undefined
              ? {}
              : { startDate: body.startDate === null ? null : toDate(body.startDate) }),
            ...(body.releaseDate === undefined
              ? {}
              : { releaseDate: body.releaseDate === null ? null : toDate(body.releaseDate) }),
          },
        })
        await recordPlanning(tx, actorId, 'version.update', 'version', id, {
          projectId,
          fields: Object.keys(body).sort(),
        })

        return (await loadVersionView(tx, projectId, id)) as VersionView
      })
    } catch (error) {
      throw nameTaken(error)
    }
  }

  /**
   * Livre une version à livrer : la date (aujourd'hui sans elle), et les tickets non terminés restent, passent dans une
   * autre version à livrer ou perdent leur version, selon `unfinished`, dans la même transaction.
   */
  async release(
    projectId: string,
    actorId: string | null,
    id: string,
    body: ReleaseVersionBody,
  ): Promise<VersionView> {
    return this.outbox.transaction(async (tx) => {
      await lockProject(tx, projectId)
      const version = await tx.version.findFirst({ where: { id, projectId } })
      if (version === null) {
        throw new Refusal('not_found')
      }
      if (version.state !== 'unreleased') {
        throw new Refusal('version_state')
      }
      const unfinished = await tx.issue.findMany({
        where: { projectId, fixVersionId: id, status: { category: { not: 'done' } } },
        select: { id: true },
      })
      if (unfinished.length > 0 && body.unfinished === undefined) {
        throw new Refusal('unfinished_tickets')
      }
      const before = { id, name: version.name }
      if (body.unfinished === 'clear') {
        await moveTickets(
          tx,
          actorId,
          'fixVersionId',
          unfinished.map((row) => ({ id: row.id, before })),
          null,
        )
      } else if (body.unfinished === 'move' && body.moveToVersionId !== undefined) {
        const target = await tx.version.findFirst({
          where: { id: body.moveToVersionId, projectId },
          select: { id: true, name: true, state: true },
        })
        if (target === null || target.id === id) {
          throw new Refusal('invalid')
        }
        if (target.state !== 'unreleased') {
          throw new Refusal(target.state === 'archived' ? 'version_archived' : 'version_state')
        }
        await moveTickets(
          tx,
          actorId,
          'fixVersionId',
          unfinished.map((row) => ({ id: row.id, before })),
          { id: target.id, name: target.name },
        )
      }
      const releaseDate = body.releaseDate ?? today()
      await tx.version.update({
        where: { id },
        data: { state: 'released', releaseDate: toDate(releaseDate), releasedAt: new Date() },
      })
      await recordPlanning(tx, actorId, 'version.release', 'version', id, {
        projectId,
        name: version.name,
        releaseDate,
        unfinished: unfinished.length,
        treatment: body.unfinished ?? null,
      })
      await this.outbox.write(tx, {
        name: 'version.released',
        projectId,
        actor: actorId === null ? null : { kind: 'user', id: actorId },
        version: { id, name: version.name, releasedAt: releaseDate },
      })

      return (await loadVersionView(tx, projectId, id)) as VersionView
    })
  }

  /** Archive une version qui ne l'est pas encore : elle ne reçoit plus de ticket. */
  async archive(projectId: string, actorId: string, id: string): Promise<VersionView> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const version = await tx.version.findFirst({ where: { id, projectId } })
      if (version === null) {
        throw new Refusal('not_found')
      }
      if (version.state === 'archived') {
        throw new Refusal('version_state')
      }
      await tx.version.update({ where: { id }, data: { state: 'archived' } })
      await recordPlanning(tx, actorId, 'version.archive', 'version', id, {
        projectId,
        name: version.name,
      })

      return (await loadVersionView(tx, projectId, id)) as VersionView
    })
  }

  /** Supprime une version vide ; des tickets qui la portent encore la retiennent. */
  async remove(projectId: string, actorId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const version = await tx.version.findFirst({ where: { id, projectId } })
      if (version === null) {
        throw new Refusal('not_found')
      }
      if ((await tx.issue.count({ where: { fixVersionId: id } })) > 0) {
        throw new Refusal('version_in_use')
      }
      await tx.version.delete({ where: { id } })
      await recordPlanning(tx, actorId, 'version.delete', 'version', id, {
        projectId,
        name: version.name,
      })
    })
  }
}
