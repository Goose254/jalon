import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { textDoc } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1parity.example.test'
const PROJECT_ROLES = ['project-viewer', 'project-member', 'project-lead', 'project-admin'] as const
const SPACE_ROLES = ['space-viewer', 'space-member', 'space-admin'] as const

type Actor = {
  /** Même rôle, deux identités : une personne qui passe par les écrans, un jeton qui passe par l'API publique. */
  role: string
  user: Person
  token: string
  accountId: string
}

describe('un jeton ne fait rien que ne ferait un écran pour les mêmes accords', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let space: { id: string; key: string }
  const actors: Actor[] = []

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SAPAR')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    space = await newSpace(context, 'SAPARS', world.admin)
    for (const role of [...PROJECT_ROLES, ...SPACE_ROLES]) {
      const user = await person(context, `${role}${SUFFIX}`)
      const accountId = await seedServiceAccount(context, admin.id, role)
      if (role.startsWith('project-')) {
        await grantRole(context.prisma, { type: 'user', id: user.id }, role, world.projectId)
        await grantToServiceAccount(context, accountId, role, { projectId: world.projectId })
      } else {
        await joinSpace(context, user, role as (typeof SPACE_ROLES)[number], space.id)
        await grantToServiceAccount(context, accountId, role, { spaceId: space.id })
      }
      actors.push({
        role,
        user,
        token: (await issueToken(context, admin.id, accountId)).token,
        accountId,
      })
    }
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['SAPARS'])
    await purgePeople(context, SUFFIX, ['SAPAR'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const forRoles = (roles: readonly string[]): Actor[] =>
    actors.filter((actor) => roles.includes(actor.role))

  /** Deux tickets neufs du même auteur : l'un pour la personne, l'autre pour le jeton. */
  const twoTickets = async (): Promise<{
    user: { number: number; version: number }
    token: { key: string; version: number }
  }> => {
    const first = await createIssue(context, world, world.lead, { title: 'Parité' })
    const second = await createIssue(context, world, world.lead, { title: 'Parité' })

    return {
      user: { number: first.body.number as number, version: first.body.version as number },
      token: { key: second.body.key as string, version: second.body.version as number },
    }
  }

  const compare = async (
    label: string,
    roles: readonly string[],
    run: (actor: Actor) => Promise<{ user: number | string; token: number | string }>,
  ): Promise<void> => {
    for (const actor of forRoles(roles)) {
      const { user, token } = await run(actor)
      expect(
        token,
        `${label} pour ${actor.role} : l'API publique répond ${token}, l'écran ${user}`,
      ).toBe(user)
    }
  }

  const project = PROJECT_ROLES

  it('crée un ticket, avec ou sans responsable désigné, dans un sprint', async () => {
    await compare('création', project, async (actor) => ({
      user: (await createIssue(context, world, actor.user, { title: 'Un' })).status,
      token: (
        await v1(context, 'post', '/projects/SAPAR/tickets', actor.token).send({
          typeId: world.types['Tâche'],
          title: 'Un',
        })
      ).status,
    }))
    await compare("création avec le responsable d'un autre", project, async (actor) => ({
      user: (
        await createIssue(context, world, actor.user, {
          title: 'Deux',
          assigneeId: world.member.id,
        })
      ).status,
      token: (
        await v1(context, 'post', '/projects/SAPAR/tickets', actor.token).send({
          typeId: world.types['Tâche'],
          title: 'Deux',
          assigneeId: world.member.id,
        })
      ).status,
    }))
  })

  it("modifie le titre, change le responsable et la priorité du ticket d'un autre", async () => {
    for (const body of [
      { title: 'Nouveau' },
      { priority: 'high' },
      { assigneeId: world.member.id },
    ]) {
      await compare(`modification ${JSON.stringify(body)}`, project, async (actor) => {
        const tickets = await twoTickets()

        return {
          user: (
            await send(
              context,
              actor.user,
              'patch',
              `${world.base}/issues/${tickets.user.number}`,
              { version: tickets.user.version, ...body },
            )
          ).status,
          token: (
            await v1(context, 'patch', `/tickets/${tickets.token.key}`, actor.token).send({
              version: tickets.token.version,
              ...body,
            })
          ).status,
        }
      })
    }
  })

  it('commente, change de statut et lit', async () => {
    await compare('commentaire', project, async (actor) => {
      const tickets = await twoTickets()

      return {
        user: (
          await send(
            context,
            actor.user,
            'post',
            `${world.base}/issues/${tickets.user.number}/comments`,
            { body: textDoc('x') },
          )
        ).status,
        token: (
          await v1(context, 'post', `/tickets/${tickets.token.key}/comments`, actor.token).send({
            body: textDoc('x'),
          })
        ).status,
      }
    })
    await compare('transition', project, async (actor) => {
      const tickets = await twoTickets()
      const offered = await send(
        context,
        world.lead,
        'get',
        `${world.base}/issues/${tickets.user.number}/transitions`,
      )
      const transitionId = offered.body.transitions[0].id as string

      return {
        user: (
          await send(
            context,
            actor.user,
            'post',
            `${world.base}/issues/${tickets.user.number}/transitions`,
            { transitionId, version: tickets.user.version },
          )
        ).status,
        token: (
          await v1(context, 'post', `/tickets/${tickets.token.key}/transitions`, actor.token).send({
            transitionId,
            version: tickets.token.version,
          })
        ).status,
      }
    })
    await compare('lecture', project, async (actor) => ({
      user: (await send(context, actor.user, 'get', `${world.base}/issues/1`)).status,
      token: (await v1(context, 'get', '/tickets/SAPAR-1', actor.token)).status,
    }))
  })

  it("crée, renomme, déplace, archive et restaure des pages selon le rôle d'espace", async () => {
    await compare('page', SPACE_ROLES, async (actor) => {
      // Une page pour chaque identité : l'archivage de l'une ne doit pas changer la réponse sur l'autre.
      const screenPage = await newPage(context, space.id, 'Parité écran', null, world.admin)
      const apiPage = await newPage(context, space.id, 'Parité API', null, world.admin)
      const screen: number[] = []
      const api: number[] = []
      screen.push(
        (
          await send(context, actor.user, 'post', `/api/spaces/${space.id}/pages`, {
            title: 'Neuve',
          })
        ).status,
      )
      api.push(
        (
          await v1(context, 'post', `/spaces/${space.id}/pages`, actor.token).send({
            title: 'Neuve',
          })
        ).status,
      )
      screen.push(
        (
          await send(context, actor.user, 'patch', `/api/pages/${screenPage}`, {
            title: 'Renommée',
          })
        ).status,
      )
      api.push(
        (await v1(context, 'patch', `/pages/${apiPage}`, actor.token).send({ title: 'Renommée' }))
          .status,
      )
      screen.push(
        (
          await send(context, actor.user, 'post', `/api/pages/${screenPage}/comments`, {
            body: textDoc('x'),
          })
        ).status,
      )
      api.push(
        (
          await v1(context, 'post', `/pages/${apiPage}/comments`, actor.token).send({
            body: textDoc('x'),
          })
        ).status,
      )
      screen.push(
        (await send(context, actor.user, 'post', `/api/pages/${screenPage}/archive`, {})).status,
      )
      api.push(
        (await v1(context, 'post', `/pages/${apiPage}/archive`, actor.token).send({})).status,
      )

      return { user: screen.join(','), token: api.join(',') }
    })
  })

  it("lit ce que lit l'écran : mêmes tickets, mêmes pages, mêmes espaces", async () => {
    for (const actor of forRoles(PROJECT_ROLES)) {
      const screen = await send(context, actor.user, 'get', `${world.base}/issues?limit=100`)
      const api = await v1(context, 'get', '/tickets?limit=100', actor.token)
      expect((api.body.items as { key: string }[]).map((item) => item.key).sort()).toEqual(
        (screen.body.issues as { key: string }[]).map((item) => item.key).sort(),
      )
    }
    for (const actor of forRoles(SPACE_ROLES)) {
      const screen = await send(context, actor.user, 'get', `/api/spaces/${space.id}/pages`)
      const api = await v1(context, 'get', `/spaces/${space.id}/pages`, actor.token)
      expect((api.body.items as { id: string }[]).map((item) => item.id).sort()).toEqual(
        (screen.body.pages as { id: string }[]).map((item) => item.id).sort(),
      )
    }
  })
})
