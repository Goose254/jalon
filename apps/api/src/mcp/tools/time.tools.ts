/*
 * Le temps d'un ticket : ses sommes, les saisies que l'appelant peut voir, et l'ajout d'une saisie à son nom. Le
 * service laisse `issue.time.log` à la route : l'outil de saisie le vérifie lui-même. La saisie est réservée aux
 * personnes : un compte de service, qui ne tient pas de feuille de temps, est refusé avant toute lecture.
 */

// -- Imports bibliothèques --
import { ForbiddenException } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { CREATES, READ_ONLY, UNTRUSTED_NOTE, idempotencyKey, line, ticketKey } from './shared.js'
import { createWorkLogBody } from '../../time-tracking/time.schemas.js'
import type { TimeFigures } from '../../time-tracking/time.types.js'
import { judge } from '../mcp-errors.js'
import { delimited, ticketUrl, userContent } from '../mcp-result.js'
import { defineTool } from '../tool.types.js'

const entryFields = createWorkLogBody.shape

const figuresText = (figures: TimeFigures): string =>
  [
    `${String(figures.loggedMinutes)} min logged`,
    figures.estimateMinutes === null
      ? 'no estimate'
      : `estimate ${String(figures.estimateMinutes)} min, ${String(figures.remainingMinutes)} min remaining`,
  ].join(', ')

const getTicketTime = defineTool({
  name: 'jalon_get_ticket_time',
  title: 'Get the time spent on a ticket',
  description:
    'Time of a ticket in minutes: estimate, logged and remaining, for the ticket itself, its sub-tasks and both together, then the time entries you may see (`scope` is `own` when only yours are listed, `all` otherwise). A project without time tracking answers `time_tracking_disabled`.',
  input: z.strictObject({ ticket: ticketKey }),
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'project.read')
    const time = await kit.time.read(principal, projectId, number)
    const entries = time.entries.map((entry) => ({
      id: entry.id,
      author: entry.author?.displayName ?? null,
      workedOn: entry.workedOn,
      minutes: entry.minutes,
      note:
        entry.note === ''
          ? null
          : userContent(`note of time entry ${entry.id} on ${args.ticket}`, entry.note),
    }))

    return {
      text: [
        `${args.ticket}: ${figuresText(time.own)}.`,
        time.subtasks === null ? '' : `With sub-tasks: ${figuresText(time.total)}.`,
        `${String(entries.length)} entry(ies), ${time.scope === 'own' ? 'yours only' : 'of everyone'}:`,
        ...entries.flatMap((entry) => [
          line(`- ${entry.workedOn}: ${String(entry.minutes)} min`, entry.author),
          ...(entry.note === null ? [] : [delimited(context, entry.note)]),
        ]),
        UNTRUSTED_NOTE,
      ]
        .filter((part) => part !== '')
        .join('\n'),
      data: {
        ticket: args.ticket,
        url: ticketUrl(kit.origin, args.ticket),
        own: time.own,
        subtasks: time.subtasks,
        total: time.total,
        scope: time.scope,
        entries,
      },
    }
  },
})

const logTime = defineTool({
  name: 'jalon_log_time',
  title: 'Log time on a ticket',
  description:
    'Adds one time entry on a ticket in your name. Only for a person, through a connection they approved: a service account is refused (403). Without `workedOn`, the day is today in your time zone; a later day is refused. A project without time tracking answers `time_tracking_disabled`. Entries cannot be edited or deleted with this server.',
  input: z.strictObject({
    ticket: ticketKey,
    minutes: entryFields.minutes.describe('Duration in minutes.'),
    workedOn: entryFields.workedOn.optional().describe('Day worked, `YYYY-MM-DD`.'),
    note: entryFields.note.describe('Plain text.'),
    idempotencyKey,
  }),
  annotations: CREATES,
  run: async ({ principal, kit }, args) => {
    if (principal.connection === undefined) {
      throw new ForbiddenException()
    }
    const { projectId, number } = await kit.ticket(principal, args.ticket, 'issue.time.log')
    const workedOn = args.workedOn ?? (await kit.time.read(principal, projectId, number)).today
    const body = judge(createWorkLogBody, {
      minutes: args.minutes,
      workedOn,
      ...(args.note === undefined ? {} : { note: args.note }),
    })
    const entry = await kit.idempotency.runKeyed(
      args.idempotencyKey,
      'POST mcp/jalon_log_time',
      args,
      principal,
      async () => {
        const created = await kit.time.create(principal, projectId, number, body)

        return { id: created.id, workedOn: created.workedOn, minutes: created.minutes }
      },
    )
    const url = ticketUrl(kit.origin, args.ticket)

    return {
      text: `Logged ${String(entry.minutes)} min on ${args.ticket} for ${entry.workedOn}. ${url}`,
      data: { ...entry, ticket: args.ticket, url },
    }
  },
})

export const timeTools = [getTicketTime, logTime]
