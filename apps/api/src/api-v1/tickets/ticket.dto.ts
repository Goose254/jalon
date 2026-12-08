// -- Imports bibliothèques --
import {
  EPIC_COLORS,
  ISSUE_PRIORITIES,
  ISSUE_STATUS_CATEGORIES,
  SPRINT_STATES,
  VERSION_STATES,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { AvailableTransition } from '../../issues/issue-transition.service.js'
import type { IssueView } from '../../issues/issue.types.js'
import { actorSchema, dateOnly, dateTime, documentJson, toActor } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

const epicColorSchema = z
  .enum(EPIC_COLORS)
  .nullable()
  .describe('Badge colour of an epic, a name from a fixed palette; null for none.')

const statusSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  category: z.enum(ISSUE_STATUS_CATEGORIES),
})

export const ticketSchema = z
  .object({
    id: z.uuid(),
    key: z.string().describe('Human-readable key, for example `PROJ-12`.'),
    number: z.number().int(),
    projectId: z.uuid(),
    type: z.object({
      id: z.uuid(),
      name: z.string(),
      isEpic: z.boolean(),
      isSubtask: z
        .boolean()
        .describe('A sub-task always has a parent that is neither an epic nor a sub-task.'),
    }),
    status: statusSchema,
    priority: z.enum(ISSUE_PRIORITIES),
    title: z.string(),
    description: documentJson.nullable(),
    reporter: actorSchema.nullable(),
    assignee: actorSchema.nullable(),
    parent: z
      .object({ id: z.uuid(), key: z.string(), title: z.string(), epicColor: epicColorSchema })
      .nullable()
      .describe('The parent epic, or the parent ticket of a sub-task.'),
    subtaskCount: z.number().int().describe('Number of sub-tasks of the ticket.'),
    dueDate: dateOnly.nullable(),
    startDate: dateOnly.nullable(),
    points: z.number().nullable(),
    epicColor: epicColorSchema.describe(
      'Badge colour of an epic, a name from a fixed palette; always null for another type.',
    ),
    sprint: z.object({ id: z.uuid(), name: z.string(), state: z.enum(SPRINT_STATES) }).nullable(),
    fixVersion: z
      .object({ id: z.uuid(), name: z.string(), state: z.enum(VERSION_STATES) })
      .nullable(),
    labels: z.array(z.string()),
    custom: z.record(z.string(), z.json()).describe('Custom field values by field key.'),
    version: z
      .number()
      .int()
      .describe('Write counter: send it back when editing or transitioning (optimistic locking).'),
    commentCount: z.number().int(),
    attachmentCount: z.number().int(),
    archivedAt: dateTime
      .nullable()
      .describe(
        'When the ticket was archived; null for an active ticket. An archived ticket is read-only.',
      ),
    createdAt: dateTime,
    updatedAt: dateTime,
  })
  .meta({ id: 'Ticket' })

export type TicketDto = z.infer<typeof ticketSchema>

export const ticketPageSchema = pageOf(ticketSchema, 'TicketPage')

/** La forme publique d'un ticket : les champs de rang, d'icône, de couleur et de suivi des écrans n'en font pas partie. */
export const toTicket = (issue: IssueView): TicketDto => ({
  id: issue.id,
  key: issue.key,
  number: issue.number,
  projectId: issue.projectId,
  type: {
    id: issue.type.id,
    name: issue.type.name,
    isEpic: issue.type.isEpic,
    isSubtask: issue.type.isSubtask,
  },
  status: { id: issue.status.id, name: issue.status.name, category: issue.status.category },
  priority: issue.priority,
  title: issue.title,
  description: issue.description,
  reporter: toActor(issue.reporter),
  assignee: toActor(issue.assignee),
  parent:
    issue.parent === null
      ? null
      : {
          id: issue.parent.id,
          key: issue.parent.key,
          title: issue.parent.title,
          epicColor: issue.parent.epicColor,
        },
  subtaskCount: issue.subtaskCount,
  dueDate: issue.dueDate,
  startDate: issue.startDate,
  points: issue.points,
  epicColor: issue.epicColor,
  sprint:
    issue.sprint === null
      ? null
      : { id: issue.sprint.id, name: issue.sprint.name, state: issue.sprint.state },
  fixVersion:
    issue.fixVersion === null
      ? null
      : { id: issue.fixVersion.id, name: issue.fixVersion.name, state: issue.fixVersion.state },
  labels: issue.labels,
  custom: issue.custom,
  version: issue.version,
  commentCount: issue.commentCount,
  attachmentCount: issue.attachmentCount,
  archivedAt: issue.archivedAt === null ? null : issue.archivedAt.toISOString(),
  createdAt: issue.createdAt.toISOString(),
  updatedAt: issue.updatedAt.toISOString(),
})

export const transitionSchema = z
  .object({ id: z.uuid(), name: z.string(), toStatus: statusSchema })
  .meta({ id: 'Transition' })

export const transitionPageSchema = pageOf(transitionSchema, 'TransitionPage')

export const toTransition = (
  transition: AvailableTransition,
): z.infer<typeof transitionSchema> => ({
  id: transition.id,
  name: transition.name,
  toStatus: {
    id: transition.toStatus.id,
    name: transition.toStatus.name,
    category: transition.toStatus.category,
  },
})
