/*
 * Outils des tests des tickets récurrents : un projet de test, l'écriture d'une récurrence, son avance à une occurrence
 * choisie et le passage de la tâche à un instant choisi.
 */

// -- Imports bibliothèques --
import type { RecurrenceSchedule } from '@jalon/shared'
import type { Response } from 'supertest'
import { expect } from 'vitest'

// -- Imports internes --
import type { AccountsContext } from './accounts.js'
import { automationKit } from './automation.js'
import type { AutomationKit } from './automation.js'
import { send } from './people.js'
import { RecurrenceRunner } from '../../src/recurrences/recurrence-runner.service.js'
import type { RecurrenceRunView } from '../../src/recurrences/recurrence.types.js'

/** Chaque jour à 9 h UTC depuis le 1er janvier 2026. */
export const DAILY: RecurrenceSchedule = {
  frequency: { kind: 'daily', every: 1, workingDays: false },
  hour: 9,
  timeZone: 'UTC',
  startDate: '2026-01-01',
  end: { kind: 'never' },
}

type RecurrenceRow = Awaited<
  ReturnType<AccountsContext['prisma']['ticketRecurrence']['findUniqueOrThrow']>
>

export type RecurrenceKit = {
  kit: AutomationKit
  path: (suffix?: string) => string
  /** Écrit une récurrence et rend la réponse ; `expected` est le code attendu. */
  add: (body?: Record<string, unknown>, expected?: number) => Promise<Response>
  /** Écrit une récurrence dont la prochaine occurrence est `at` ; rend son identifiant. */
  dueAt: (at: string, body?: Record<string, unknown>) => Promise<string>
  run: (now: string) => Promise<number>
  /** La ligne en base. */
  row: (id: string) => Promise<RecurrenceRow>
  runs: (id: string) => Promise<RecurrenceRunView[]>
  /** Les titres des tickets du projet, dans l'ordre de création. */
  titles: () => Promise<string[]>
}

export const recurrenceKit = async (
  context: AccountsContext,
  suffix: string,
  key: string,
): Promise<RecurrenceKit> => {
  const kit = await automationKit(context, suffix, key)
  const { world } = kit
  const path = (rest = ''): string => `${world.base}/recurrences${rest}`
  const add: RecurrenceKit['add'] = async (body = {}, expected = 201) => {
    const response = await send(context, world.admin, 'post', path(), {
      name: 'Sauvegarde',
      typeId: world.types['Tâche'],
      title: 'Vérifier la sauvegarde',
      schedule: DAILY,
      ...body,
    })
    expect(response.status, JSON.stringify(response.body)).toBe(expected)

    return response
  }

  return {
    kit,
    path,
    add,
    dueAt: async (at, body) => {
      const id = (await add(body)).body.id as string
      await context.prisma.ticketRecurrence.update({
        where: { id },
        data: { nextRunAt: new Date(at) },
      })

      return id
    },
    run: (now) => context.app.get(RecurrenceRunner).run(new Date(now)),
    row: (id) => context.prisma.ticketRecurrence.findUniqueOrThrow({ where: { id } }),
    runs: async (id) =>
      (await send(context, world.admin, 'get', path(`/${id}/runs`))).body
        .runs as RecurrenceRunView[],
    titles: async () =>
      (
        await context.prisma.issue.findMany({
          where: { projectId: world.projectId },
          select: { title: true },
          orderBy: { number: 'asc' },
        })
      ).map((issue) => issue.title),
  }
}
