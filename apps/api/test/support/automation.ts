/* eslint-disable @typescript-eslint/no-explicit-any */
/*
 * Outils des tests des règles d'automatisation : un projet de test, l'écriture d'une règle, la remise de l'outbox (où
 * l'écouteur des règles est enregistré) et la lecture d'un ticket, de son historique et du journal d'une règle.
 */

// -- Imports bibliothèques --
import type { Response } from 'supertest'
import { expect } from 'vitest'

// -- Imports internes --
import type { AccountsContext } from './accounts.js'
import { send } from './people.js'
import type { Person } from './people.js'
import { createIssue, seedTicketWorld } from './tickets.js'
import type { TicketWorld } from './tickets.js'
import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'

export type StatusName = keyof TicketWorld['statuses']

export type AutomationKit = {
  world: TicketWorld
  /** Écrit une règle (créée active) et rend la réponse ; `expected` est le code attendu. */
  rule: (body: Record<string, unknown>, expected?: number) => Promise<Response>
  /** Remet toutes les lignes prêtes de l'outbox aux écouteurs, règles comprises. */
  drain: () => Promise<number>
  create: (body?: Record<string, unknown>, who?: Person) => Promise<{ number: number; id: string }>
  issue: (number: number) => Promise<Record<string, any>>
  transition: (number: number, name: StatusName, who?: Person) => Promise<Response>
  history: (number: number) => Promise<Record<string, any>[]>
  runs: (ruleId: string) => Promise<Record<string, any>[]>
  path: (suffix?: string) => string
  /** Retire le rôle de la personne sur le projet, par la route des membres. */
  removeMember: (who: Person) => Promise<void>
}

/** Un projet de test `key` et ses outils ; une règle sans nom s'appelle « Règle ». */
export const automationKit = async (
  context: AccountsContext,
  suffix: string,
  key: string,
): Promise<AutomationKit> => {
  const world = await seedTicketWorld(context, suffix, key)
  const path = (rest = ''): string => `${world.base}/automation-rules${rest}`
  const issue = async (number: number): Promise<Record<string, any>> =>
    (await send(context, world.admin, 'get', `${world.base}/issues/${number}`)).body

  return {
    world,
    path,
    rule: async (body, expected = 201) => {
      const response = await send(context, world.admin, 'post', path(), {
        name: 'Règle',
        conditions: {},
        ...body,
      })
      expect(response.status, JSON.stringify(response.body)).toBe(expected)

      return response
    },
    drain: async () => {
      // Les lignes laissées par d'autres suites passent d'abord : on remet jusqu'à épuisement.
      let total = 0
      let count = 0
      do {
        count = await context.app.get(OutboxDispatcher).drain(1_000)
        total += count
      } while (count > 0)

      return total
    },
    create: async (body = {}, who = world.member) => {
      const created = await createIssue(context, world, who, body)
      expect(created.status, JSON.stringify(created.body)).toBe(201)

      return { number: created.body.number as number, id: created.body.id as string }
    },
    issue,
    transition: async (number, name, who = world.admin) => {
      const current = await issue(number)
      const offered = (
        await send(context, who, 'get', `${world.base}/issues/${number}/transitions`)
      ).body.transitions as { id: string; toStatus: { name: string } }[]
      const step = offered.find((transition) => transition.toStatus.name === name)

      return send(context, who, 'post', `${world.base}/issues/${number}/transitions`, {
        transitionId: step?.id,
        version: current.version,
      })
    },
    history: async (number) =>
      (await send(context, world.admin, 'get', `${world.base}/issues/${number}/history`)).body
        .changes,
    runs: async (ruleId) =>
      (await send(context, world.admin, 'get', path(`/${ruleId}/runs`))).body.runs,
    removeMember: async (who) => {
      const members = (await send(context, world.admin, 'get', `${world.base}/members`)).body
        .members as { id: string; principalId: string }[]
      const binding = members.find((member) => member.principalId === who.id)
      const removed = await send(
        context,
        world.admin,
        'delete',
        `${world.base}/members/${binding?.id}`,
      )
      expect(removed.status).toBe(204)
    },
  }
}
