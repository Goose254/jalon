import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { grantRole } from './authz.js'
import { person, purgePeople, send, withInstanceRole } from './people.js'
import type { Person } from './people.js'

/** Un projet de test avec une personne par rôle, et le workflow par défaut résolu par nom. */
export type TicketWorld = {
  projectId: string
  base: string
  admin: Person
  lead: Person
  member: Person
  otherMember: Person
  viewer: Person
  outsider: Person
  types: Record<'Epic' | 'Story' | 'Tâche' | 'Bug' | 'Sous-tâche', string>
  statuses: Record<'À faire' | 'En cours' | 'Examiner' | 'Terminé', string>
}

type TypeNames = keyof TicketWorld['types']
type StatusNames = keyof TicketWorld['statuses']

/** Crée le projet `key` (son créateur en est l'administrateur) et accorde un rôle à chaque personne. */
export const seedTicketWorld = async (
  context: AccountsContext,
  suffix: string,
  key: string,
): Promise<TicketWorld> => {
  const admin = await withInstanceRole(context, `admin${suffix}`, 'project-creator')
  const created = await send(context, admin, 'post', '/api/projects', {
    key,
    name: `Projet ${key}`,
  })
  const projectId = created.body.id as string
  const grant = async (email: string, slug: string): Promise<Person> => {
    const who = await person(context, `${email}${suffix}`)
    await grantRole(context.prisma, { type: 'user', id: who.id }, slug, projectId)

    return who
  }
  const base = `/api/projects/${projectId}`
  const workflow = (await send(context, admin, 'get', `${base}/workflow`)).body as {
    types: { id: string; name: string }[]
    statuses: { id: string; name: string }[]
  }

  return {
    projectId,
    base,
    admin,
    lead: await grant('lead', 'project-lead'),
    member: await grant('member', 'project-member'),
    otherMember: await grant('othermember', 'project-member'),
    viewer: await grant('viewer', 'project-viewer'),
    outsider: await person(context, `outsider${suffix}`),
    types: Object.fromEntries(workflow.types.map((type) => [type.name, type.id])) as Record<
      TypeNames,
      string
    >,
    statuses: Object.fromEntries(
      workflow.statuses.map((status) => [status.name, status.id]),
    ) as Record<StatusNames, string>,
  }
}

/** Crée un ticket par l'API ; `title` et le type Tâche sont les valeurs par défaut. */
export const createIssue = (
  context: AccountsContext,
  world: TicketWorld,
  who: Person,
  body: Record<string, unknown> = {},
): Promise<Response> =>
  send(context, who, 'post', `${world.base}/issues`, {
    typeId: world.types['Tâche'],
    title: 'Un ticket',
    ...body,
  })

export const purgeTickets = (
  context: AccountsContext,
  suffix: string,
  keys: readonly string[],
): Promise<void> => purgePeople(context, suffix, keys)
