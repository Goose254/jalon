// -- Imports bibliothèques --
import { formatIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { claimIssue, readIssue } from './issue-claim.repo.js'
import { assertFieldsActive } from './issue-custom.repo.js'
import { toChangeData, toData, toDate } from './issue-data.repo.js'
import { replaceLabels } from './issue-labels.repo.js'
import {
  RejectedError,
  assertFixVersion,
  assertNotEpicInSprint,
  assertShape,
  assertSprint,
  assertType,
} from './issue-structure.repo.js'
import { followParent, inheritedPlacement } from './issue-subtask.repo.js'
import type { Placement } from './issue-subtask.repo.js'
import type {
  ChangeRow,
  CreateResult,
  IssueFields,
  JsonObject,
  NewIssue,
  WriteResult,
} from './issue.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { StoredCustom } from '../fields/fields.types.js'
import { insertNotifications } from '../notifications/notification.repo.js'
import { EMPTY_PLAN } from '../notifications/notification.types.js'
import type { NotificationPlan } from '../notifications/notification.types.js'
import { nextRank } from '../planning/rank/rank.repo.js'
import { indexDescription, indexTitle } from '../search/search-index.repo.js'
import { addWatchers } from '../watchers/watcher.repo.js'
import { lockProject, nextIssueNumber } from '../workflow/project-counter.repo.js'
import { wipBlocks } from '../workflow/wip-limit.repo.js'

/**
 * Écritures des tickets. Chacune se fait dans une transaction qui écrit aussi l'historique ; une écriture qui porte
 * une version périmée ne touche rien.
 */
@Injectable()
export class IssueWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée le ticket sous le numéro suivant du projet, dans le premier statut de la catégorie à faire. */
  async create(
    projectId: string,
    input: NewIssue,
    notifications: NotificationPlan = EMPTY_PLAN,
  ): Promise<CreateResult> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<CreateResult> => {
        const number = await nextIssueNumber(tx, projectId)
        const type = await assertType(tx, projectId, input.typeId)
        const placement = await inheritedPlacement(tx, projectId, type.isSubtask, input)
        const status =
          (await tx.issueStatus.findFirst({
            where: { projectId, category: 'todo' },
            orderBy: { position: 'asc' },
            select: { id: true, name: true },
          })) ??
          (await tx.issueStatus.findFirstOrThrow({
            where: { projectId },
            orderBy: { position: 'asc' },
            select: { id: true, name: true },
          }))
        const custom = input.custom ?? { stored: {}, rows: [] }
        await assertFieldsActive(tx, projectId, Object.keys(custom.stored))
        const sprint =
          placement.sprintId === null
            ? null
            : await assertSprint(tx, projectId, null, placement.sprintId)
        const fixVersion =
          placement.fixVersionId === null
            ? null
            : await assertFixVersion(tx, projectId, placement.fixVersionId)
        const created = await tx.issue.create({
          data: {
            projectId,
            number,
            typeId: type.id,
            statusId: status.id,
            priority: input.priority,
            title: input.title,
            reporterId: input.reporterId,
            assigneeId: input.assigneeId,
            parentId: input.parentId,
            ...(input.description === null
              ? {}
              : { description: input.description as Prisma.InputJsonObject }),
            ...(input.dueDate === null ? {} : { dueDate: toDate(input.dueDate) }),
            ...(input.startDate == null ? {} : { startDate: toDate(input.startDate) }),
            ...(input.points == null ? {} : { points: input.points }),
            sprintId: placement.sprintId,
            fixVersionId: placement.fixVersionId,
            rank: await nextRank(tx, projectId),
            custom: custom.stored as Prisma.InputJsonObject,
          },
          select: { id: true },
        })
        await assertNotEpicInSprint(tx, created.id)
        if (input.parentId !== null || type.isSubtask) {
          await assertShape(tx, projectId, created.id)
        }
        await replaceLabels(tx, projectId, created.id, input.labels)
        await addWatchers(tx, created.id, [input.reporterId, input.assigneeId])
        await tx.issueChange.create({
          data: toChangeData(created.id, input.reporterId, {
            field: 'created',
            before: null,
            after: { title: input.title, type, status, priority: input.priority },
          }),
        })
        await tx.issueChange.createMany({
          data: [
            ...(sprint === null ? [] : [{ field: 'sprint', before: null, after: sprint }]),
            ...(fixVersion === null
              ? []
              : [{ field: 'fixVersion', before: null, after: fixVersion }]),
            ...custom.rows,
          ].map((row) => toChangeData(created.id, input.reporterId, row)),
        })
        await indexDescription(tx, projectId, created.id, input.title, input.description)
        await insertNotifications(tx, created.id, input.reporterId, notifications)

        return { kind: 'created', issue: await readIssue(tx, created.id) }
      })
    } catch (error) {
      if (error instanceof RejectedError) {
        return { kind: 'rejected', reason: error.reason }
      }
      throw error
    }
  }

  /**
   * Applique `fields`, `labels` et `custom` (les valeurs complètes des champs personnalisés) au ticket si sa version est
   * `version`, et écrit `rows` ; la version monte d'un cran.
   */
  async update(
    projectId: string,
    id: string,
    version: number,
    change: {
      fields: IssueFields
      labels?: string[]
      custom?: StoredCustom
      rows: ChangeRow[]
      actorId: string
      notifications?: NotificationPlan
    },
  ): Promise<WriteResult> {
    const { fields, labels, custom, rows, actorId, notifications = EMPTY_PLAN } = change
    try {
      return await this.prisma.$transaction(async (tx): Promise<WriteResult> => {
        if (
          fields.parentId !== undefined ||
          fields.typeId !== undefined ||
          fields.sprintId !== undefined ||
          fields.fixVersionId !== undefined ||
          custom !== undefined
        ) {
          await lockProject(tx, projectId)
        }
        if (fields.sprintId !== undefined) {
          await assertSprint(tx, projectId, id, fields.sprintId)
        }
        if (fields.fixVersionId != null) {
          await assertFixVersion(tx, projectId, fields.fixVersionId)
        }
        const before: Placement | null =
          fields.sprintId !== undefined || fields.fixVersionId !== undefined
            ? await tx.issue.findFirst({
                where: { id, projectId },
                select: { sprintId: true, fixVersionId: true },
              })
            : null
        const claimed = await claimIssue(tx, projectId, id, version, toData(fields, custom))
        if (claimed !== 'claimed') {
          return { kind: claimed }
        }
        if (fields.typeId !== undefined) {
          await assertType(tx, projectId, fields.typeId)
        }
        if (fields.typeId !== undefined || fields.sprintId != null) {
          await assertNotEpicInSprint(tx, id)
        }
        if (fields.typeId !== undefined || fields.parentId !== undefined) {
          await assertShape(tx, projectId, id)
        }
        if (before !== null) {
          await followParent(tx, projectId, id, before, fields, actorId)
        }
        if (labels !== undefined) {
          await replaceLabels(tx, projectId, id, labels)
        }
        if (fields.assigneeId !== undefined) {
          await addWatchers(tx, id, [fields.assigneeId])
        }
        if (custom !== undefined) {
          await assertFieldsActive(
            tx,
            projectId,
            rows.flatMap((row) =>
              row.field.startsWith('custom:') && row.after !== null ? [row.field.slice(7)] : [],
            ),
          )
        }
        await tx.issueChange.createMany({ data: rows.map((row) => toChangeData(id, actorId, row)) })
        const issue = await readIssue(tx, id)
        if (fields.title !== undefined) {
          await indexTitle(tx, projectId, id, fields.title)
        }
        if (fields.description !== undefined) {
          await indexDescription(tx, projectId, id, issue.title, fields.description)
        }
        await insertNotifications(tx, id, actorId, notifications)

        return { kind: 'done', issue }
      })
    } catch (error) {
      if (error instanceof RejectedError) {
        return { kind: 'rejected', reason: error.reason }
      }
      throw error
    }
  }

  /** Passe le ticket au statut `to` si sa version est `version`, et écrit la ligne d'historique. */
  async moveToStatus(
    projectId: string,
    id: string,
    version: number,
    move: {
      from: { id: string; name: string }
      to: { id: string; name: string }
      /** Nul quand le système déplace le ticket pour une règle d'automatisation. */
      actorId: string | null
      /** Ce qui a causé le déplacement quand ce n'est pas une personne (la demande de fusion GitLab, par exemple). */
      source?: JsonObject
      notifications?: NotificationPlan
    },
  ): Promise<WriteResult | { kind: 'status_gone' }> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<WriteResult> => {
        // Une règle d'automatisation n'est pas limitée : seule une personne qui déplace un ticket l'est.
        if (move.actorId !== null && (await wipBlocks(tx, projectId, id, move.to.id))) {
          return { kind: 'rejected', reason: 'wip_limit_reached' }
        }
        const claimed = await claimIssue(tx, projectId, id, version, { statusId: move.to.id })
        if (claimed !== 'claimed') {
          return { kind: claimed }
        }
        await tx.issueChange.create({
          data: toChangeData(id, move.actorId, {
            field: 'status',
            before: move.from,
            after: move.source === undefined ? move.to : { ...move.to, source: move.source },
          }),
        })
        await insertNotifications(tx, id, move.actorId, move.notifications ?? EMPTY_PLAN)

        return { kind: 'done', issue: await readIssue(tx, id) }
      })
    } catch (error) {
      // Le statut de destination a été supprimé entre la lecture et l'écriture.
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2003'
      ) {
        return { kind: 'status_gone' }
      }
      throw error
    }
  }

  /**
   * Supprime le ticket ; ses enfants perdent leur parent, avec une ligne d'historique chacun. Rend les clés de
   * stockage de ses pièces jointes, à effacer par l'appelant une fois la transaction validée, ou `null` quand le
   * ticket n'existe pas, ou `'has_subtasks'` quand il a des sous-tâches, que la suppression ne laisse jamais sans parent.
   */
  async remove(
    projectId: string,
    id: string,
    actorId: string,
  ): Promise<string[] | null | 'has_subtasks'> {
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, projectId)
      const issue = await tx.issue.findFirst({
        where: { id, projectId },
        select: {
          number: true,
          project: { select: { key: true } },
          children: { select: { id: true, type: { select: { isSubtask: true } } } },
        },
      })
      if (issue === null) {
        return null
      }
      if (issue.children.some((child) => child.type.isSubtask)) {
        return 'has_subtasks'
      }
      const files = await tx.issueAttachment.findMany({
        where: { issueId: id },
        select: { storageKey: true },
      })
      const children = issue.children.map((child) => child.id)
      if (children.length > 0) {
        const before = { id, name: formatIssueKey(issue.project.key, issue.number) }
        await tx.issue.updateMany({
          where: { id: { in: children } },
          data: { parentId: null, version: { increment: 1 } },
        })
        await tx.issueChange.createMany({
          data: children.map((childId) =>
            toChangeData(childId, actorId, { field: 'parent', before, after: null }),
          ),
        })
      }
      await tx.issue.delete({ where: { id } })

      return files.map((file) => file.storageKey)
    })
  }
}
