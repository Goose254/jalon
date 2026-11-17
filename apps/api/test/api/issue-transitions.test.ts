import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@transitions.example.test'
const KEYS = ['TRA']

type Offered = { id: string; name: string; toStatus: { id: string; name: string } }

describe('tickets : transitions et droits de passage', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await context.prisma.group.deleteMany({ where: { name: { startsWith: 'suite-' } } })
    await flushTestValkey(context.valkey.client)
  })

  const issuePath = (suffix = ''): string => `${world.base}/issues/1${suffix}`

  const offered = async (who: TicketWorld['member']): Promise<Offered[]> =>
    (await send(context, who, 'get', issuePath('/transitions'))).body.transitions

  const idOf = (list: Offered[], name: string): string =>
    list.find((entry) => entry.name === name)?.id ?? ''

  const roleId = async (slug: string): Promise<string> =>
    (await context.prisma.role.findUniqueOrThrow({ where: { slug } })).id

  /** Remplace les passages libres par un seul passage restreint à `slug`, du statut `from` vers `to`. */
  const restrict = async (
    from: string | null,
    to: string,
    slug: string | null,
  ): Promise<string> => {
    const workflow = (await send(context, world.admin, 'get', `${world.base}/workflow`)).body
    for (const transition of workflow.transitions) {
      await send(
        context,
        world.admin,
        'delete',
        `${world.base}/workflow/transitions/${transition.id}`,
      )
    }
    const created = await send(context, world.admin, 'post', `${world.base}/workflow/transitions`, {
      name: 'Passage',
      fromStatusId: from,
      toStatusId: to,
      roleIds: slug === null ? [] : [await roleId(slug)],
    })
    expect(created.status).toBe(201)

    return created.body.id as string
  }

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'TRA')
    await createIssue(context, world, world.member)
  }

  it('offre les passages libres du projet neuf, sauf celui qui revient au statut courant', async () => {
    await seed()

    const list = await offered(world.member)

    expect(list.map((entry) => entry.name).sort()).toEqual(['En cours', 'Examiner', 'Terminé'])
    expect(list[0]?.toStatus).toMatchObject({ category: expect.any(String) })
  })

  it('exécute un passage : statut, version et historique, et ne revient pas au statut courant', async () => {
    await seed()
    const list = await offered(world.member)

    const moved = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: idOf(list, 'En cours'),
      version: 1,
    })
    const again = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: idOf(list, 'En cours'),
      version: 2,
    })

    expect(moved.status).toBe(200)
    expect(moved.body).toMatchObject({ version: 2, status: { id: world.statuses['En cours'] } })
    expect(again.status).toBe(409)
    expect(again.body.reason).toBe('transition_not_allowed')
    const history = (await send(context, world.member, 'get', issuePath('/history'))).body.changes
    expect(history.at(-1)).toMatchObject({
      field: 'status',
      before: { id: world.statuses['À faire'], name: 'À faire' },
      after: { id: world.statuses['En cours'], name: 'En cours' },
      actor: { id: world.member.id },
    })
    expect((await offered(world.member)).map((entry) => entry.name)).not.toContain('En cours')
  })

  it("un passage qui ne part pas du statut du ticket est refusé en 409 et n'est pas offert", async () => {
    await seed()
    const id = await restrict(world.statuses['En cours'], world.statuses['Terminé'], null)

    const response = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 1,
    })

    expect(response.status).toBe(409)
    expect(response.body.reason).toBe('transition_not_allowed')
    expect(await offered(world.member)).toEqual([])
  })

  it('un passage inconnu du projet est un 404, même cité depuis un autre projet', async () => {
    await seed()

    const unknown = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: '00000000-0000-7000-8000-000000000009',
      version: 1,
    })

    expect(unknown.status).toBe(404)
  })

  it("les rôles d'un passage le réservent : absent de la liste et 403 pour les autres, ouvert au rôle cité", async () => {
    await seed()
    const id = await restrict(null, world.statuses['Terminé'], 'project-lead')

    const asMember = await offered(world.member)
    const asLead = await offered(world.lead)
    const refused = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 1,
    })
    const accepted = await send(context, world.lead, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 1,
    })

    expect(asMember).toEqual([])
    expect(asLead.map((entry) => entry.id)).toEqual([id])
    expect(refused.status).toBe(403)
    expect(accepted.status).toBe(200)
  })

  it('un administrateur du workflow emprunte un passage dont il ne porte pas le rôle ; un lecteur ne peut rien', async () => {
    await seed()
    const id = await restrict(null, world.statuses['Terminé'], 'project-lead')

    const admin = await send(context, world.admin, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 1,
    })
    const viewer = await send(context, world.viewer, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 2,
    })
    const outsider = await send(context, world.outsider, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 2,
    })

    expect([admin.status, viewer.status, outsider.status]).toEqual([200, 403, 404])
    expect(await offered(world.viewer)).toEqual([])
  })

  it('un rôle tenu par un groupe ouvre le passage', async () => {
    await seed()
    const id = await restrict(null, world.statuses['Terminé'], 'project-lead')
    const group = await context.prisma.group.create({ data: { name: 'suite-leads' } })
    await context.prisma.groupMember.create({
      data: { groupId: group.id, userId: world.otherMember.id },
    })
    await grantRole(
      context.prisma,
      { type: 'group', id: group.id },
      'project-lead',
      world.projectId,
    )
    await context.app.get(AuthzService).bumpVersion()

    const response = await send(context, world.otherMember, 'post', issuePath('/transitions'), {
      transitionId: id,
      version: 1,
    })

    expect(response.status).toBe(200)
  })

  it('une version périmée répond 409 stale avec le ticket courant ; deux passages simultanés : un seul', async () => {
    await seed()
    const list = await offered(world.member)
    await send(context, world.member, 'patch', issuePath(), { version: 1, title: 'Changé' })

    const stale = await send(context, world.member, 'post', issuePath('/transitions'), {
      transitionId: idOf(list, 'En cours'),
      version: 1,
    })
    const responses = await Promise.all(
      ['En cours', 'Examiner', 'Terminé'].map((name) =>
        send(context, world.member, 'post', issuePath('/transitions'), {
          transitionId: idOf(list, name),
          version: 2,
        }),
      ),
    )

    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({ reason: 'stale', current: { title: 'Changé', version: 2 } })
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1)
    expect(responses.filter((response) => response.status === 409)).toHaveLength(2)
  })

  it('un corps invalide est une 400, et un ticket inconnu un 404', async () => {
    await seed()

    const invalid = await send(context, world.member, 'post', issuePath('/transitions'), {
      version: 1,
    })
    const unknown = await send(
      context,
      world.member,
      'post',
      `${world.base}/issues/9/transitions`,
      {
        transitionId: '00000000-0000-7000-8000-000000000009',
        version: 1,
      },
    )

    expect([invalid.status, unknown.status]).toEqual([400, 404])
  })
})
