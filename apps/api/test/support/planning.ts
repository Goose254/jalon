import type { AccountsContext } from './accounts.js'
import { send } from './people.js'
import { createIssue } from './tickets.js'
import type { TicketWorld } from './tickets.js'

/** Un ticket tel que les tests de planification le lisent. */
export type Ticket = {
  id: string
  number: number
  version: number
  rank: string
  points: number | null
  status: { id: string; name: string }
  sprint: { id: string; name: string; state: string } | null
  fixVersion: { id: string; name: string; state: string } | null
  epicColor: string | null
  parent: { id: string; key: string; epicColor: string | null } | null
}

/** Crée un ticket par l'API, par l'administrateur du projet ; `Tâche` par défaut. */
export const ticket = async (
  context: AccountsContext,
  world: TicketWorld,
  body: Record<string, unknown> = {},
): Promise<Ticket> => {
  const created = await createIssue(context, world, world.admin, body)
  if (created.status !== 201) {
    throw new Error(`Ticket de test refusé : ${created.status} ${JSON.stringify(created.body)}`)
  }

  return created.body as Ticket
}

export const readTicket = async (
  context: AccountsContext,
  world: TicketWorld,
  number: number,
): Promise<Ticket> =>
  (await send(context, world.admin, 'get', `${world.base}/issues/${number}`)).body as Ticket

export const enableSprints = (context: AccountsContext, world: TicketWorld) =>
  send(context, world.lead, 'put', `${world.base}/sprints/enabled`, { enabled: true })

/** Crée un sprint planifié par le responsable du projet. */
export const sprint = async (
  context: AccountsContext,
  world: TicketWorld,
  name = 'Sprint',
  extra: Record<string, unknown> = {},
): Promise<{ id: string; name: string; state: string }> => {
  const created = await send(context, world.lead, 'post', `${world.base}/sprints`, {
    name,
    ...extra,
  })
  if (created.status !== 201) {
    throw new Error(`Sprint de test refusé : ${created.status} ${JSON.stringify(created.body)}`)
  }

  return created.body as { id: string; name: string; state: string }
}

export const history = async (
  context: AccountsContext,
  world: TicketWorld,
  number: number,
): Promise<{ field: string; before: unknown; after: unknown }[]> =>
  (await send(context, world.admin, 'get', `${world.base}/issues/${number}/history`)).body.changes

/** Fait passer le ticket dans le statut `Terminé` par une transition ordinaire, par l'administrateur du projet. */
export const finish = async (
  context: AccountsContext,
  world: TicketWorld,
  number: number,
): Promise<void> => {
  const transitions = (
    await send(context, world.admin, 'get', `${world.base}/issues/${number}/transitions`)
  ).body.transitions as { id: string; toStatus: { name: string } }[]
  const done = await send(
    context,
    world.admin,
    'post',
    `${world.base}/issues/${number}/transitions`,
    {
      transitionId: transitions.find((entry) => entry.toStatus.name === 'Terminé')?.id,
      version: (await readTicket(context, world, number)).version,
    },
  )
  if (done.status !== 200) {
    throw new Error(`Transition de test refusée : ${done.status}`)
  }
}

export const DAY_1 = '2027-03-01'
export const DAY_2 = '2027-03-15'
