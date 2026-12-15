/*
 * Décor des tests de l'accès invité : un projet (ses rôles et un ticket), un espace autonome et sa page, l'instance et
 * les deux portées ouvertes aux invités, et des comptes invités avec une session d'invité ouverte directement.
 */

import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { newPage, newSpace, purgeSpaces } from './documents.js'
import { person, send } from './people.js'
import type { Person } from './people.js'
import { createIssue, purgeTickets, seedTicketWorld } from './tickets.js'
import type { TicketWorld } from './tickets.js'
import { SessionService } from '../../src/session/session.service.js'
import { SettingsService } from '../../src/settings/settings.service.js'

export type GuestWorld = TicketWorld & {
  /** Le ticket 1 du projet. */
  issueNumber: number
  issueId: string
  issuePath: string
  spaceId: string
  spaceOwner: Person
  pageId: string
}

/** Écrit l'interrupteur des invités de l'instance ; `null` retire la valeur et rend la valeur par défaut (éteint). */
export const setInstanceGuests = (context: AccountsContext, value: boolean | null): Promise<void> =>
  context.app.get(SettingsService).apply([{ key: 'guests.enabled', value }], null)

export const seedGuestWorld = async (
  context: AccountsContext,
  suffix: string,
  key: string,
  spaceKey: string,
): Promise<GuestWorld> => {
  const world = await seedTicketWorld(context, suffix, key)
  const created = await createIssue(context, world, world.member, { title: 'Ticket partagé' })
  const spaceOwner = await person(context, `spaceowner${suffix}`)
  const space = await newSpace(context, spaceKey, spaceOwner)
  const pageId = await newPage(context, space.id, 'Page partagée', null, spaceOwner)
  await setInstanceGuests(context, true)
  await context.prisma.project.update({
    where: { id: world.projectId },
    data: { guestsEnabled: true },
  })
  await context.prisma.space.update({ where: { id: space.id }, data: { guestsEnabled: true } })

  return {
    ...world,
    issueNumber: created.body.number as number,
    issueId: created.body.id as string,
    issuePath: `${world.base}/issues/${created.body.number as number}`,
    spaceId: space.id,
    spaceOwner,
    pageId,
  }
}

/** Un compte invité actif, connu du projet et de l'espace du monde, avec une session d'invité. */
export const guestAccount = async (
  context: AccountsContext,
  world: GuestWorld,
  email: string,
  options: { language?: 'fr' | 'en' } = {},
): Promise<Person> => {
  const user = await context.prisma.user.create({
    data: {
      email,
      displayName: `Invité ${email.split('@')[0] ?? ''}`,
      kind: 'guest',
      status: 'active',
      language: options.language ?? 'fr',
    },
  })
  await context.prisma.guestScope.createMany({
    data: [
      { guestId: user.id, projectId: world.projectId },
      { guestId: user.id, spaceId: world.spaceId },
    ],
  })

  return { id: user.id, email, cookie: await guestSession(context, user.id) }
}

/** Ouvre une nouvelle session d'invité pour ce compte. */
export const guestSession = async (context: AccountsContext, userId: string): Promise<string> => {
  const id = await context.app
    .get(SessionService)
    .create({ userId, ip: null, userAgent: null, method: 'local', guest: true })

  return `jalon_sid=${id}`
}

/** Partage le ticket du monde avec l'invité, par la route des membres ; renvoie l'identifiant du partage. */
export const shareTicket = async (
  context: AccountsContext,
  world: GuestWorld,
  guest: Person,
  body: Record<string, unknown> = {},
): Promise<string> => {
  const response = await send(context, world.admin, 'post', `${world.issuePath}/guest-shares`, {
    guestId: guest.id,
    level: 'comment',
    ...body,
  })
  if (response.status !== 201) {
    throw new Error(`Partage refusé (${response.status}) : ${JSON.stringify(response.body)}`)
  }

  return shareIdOf(response, guest)
}

export const sharePage = async (
  context: AccountsContext,
  world: GuestWorld,
  guest: Person,
): Promise<string> => {
  const response = await send(
    context,
    world.spaceOwner,
    'post',
    `/api/pages/${world.pageId}/guest-shares`,
    {
      guestId: guest.id,
      level: 'read',
    },
  )
  if (response.status !== 201) {
    throw new Error(`Partage refusé (${response.status}) : ${JSON.stringify(response.body)}`)
  }

  return shareIdOf(response, guest)
}

const shareIdOf = (response: Response, guest: Person): string => {
  const share = (response.body.shares as { id: string; guestId: string }[]).find(
    (candidate) => candidate.guestId === guest.id,
  )
  if (share === undefined) {
    throw new Error('Partage absent de la réponse.')
  }

  return share.id
}

export const purgeGuestWorld = async (
  context: AccountsContext,
  suffix: string,
  keys: readonly string[],
  spaceKeys: readonly string[],
): Promise<void> => {
  await purgeSpaces(context, spaceKeys)
  await purgeTickets(context, suffix, keys)
  await setInstanceGuests(context, null)
}
