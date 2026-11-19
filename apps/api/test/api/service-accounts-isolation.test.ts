import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { newPage, newSpace, joinSpace, restrict } from '../support/documents.js'
import { person, purgePeople, roleIdOf, send, withInstanceRole } from '../support/people.js'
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

const SUFFIX = '@saiso.example.test'

describe('un compte de service est un compte à part', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let accountId: string
  let token: string
  let space: { id: string; key: string }
  let pageId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SAISO')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    accountId = await seedServiceAccount(context, admin.id, 'iso')
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: world.projectId })
    space = await newSpace(context, 'SAISOS', world.admin)
    await grantToServiceAccount(context, accountId, 'space-admin', { spaceId: space.id })
    token = (await issueToken(context, world.admin.id, accountId)).token
    pageId = await newPage(context, space.id, 'Page', null, world.admin)
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await context.prisma.space.deleteMany({ where: { key: 'SAISOS' } })
    await purgePeople(context, SUFFIX, ['SAISO'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  describe('il ne se désigne pas', () => {
    it('ne se met pas dans un groupe', async () => {
      const group = await send(context, admin, 'post', '/api/admin/groups', { name: 'suite-iso' })
      expect(group.status).toBe(201)
      const added = await send(
        context,
        admin,
        'post',
        `/api/admin/groups/${group.body.id}/members`,
        {
          userId: accountId,
        },
      )
      expect(added.status).toBe(400)
      expect(await context.prisma.groupMember.count({ where: { userId: accountId } })).toBe(0)
    })

    it('ne figure pas sur une restriction de page', async () => {
      const refused = await restrict(context, world.admin, pageId, 'view', [
        { type: 'user', id: world.admin.id },
        { type: 'user', id: accountId },
      ])
      expect(refused.status).toBe(400)
      expect(
        await context.prisma.pageRestriction.count({ where: { principalId: accountId } }),
      ).toBe(0)
    })

    it("n'est pas responsable d'un ticket, à la création comme à la modification", async () => {
      const refused = await createIssue(context, world, world.lead, { assigneeId: accountId })
      expect(refused.status).toBe(400)
      const created = await createIssue(context, world, world.lead)
      const edited = await send(
        context,
        world.lead,
        'patch',
        `${world.base}/issues/${created.body.number}`,
        {
          version: created.body.version,
          assigneeId: accountId,
        },
      )
      expect(edited.status).toBe(400)
    })

    it("n'est pas mentionné dans un commentaire de ticket et ne suit pas un ticket", async () => {
      const created = await createIssue(context, world, world.lead)
      const comment = await send(
        context,
        world.member,
        'post',
        `${world.base}/issues/${created.body.number}/comments`,
        { body: mentionDoc(accountId) },
      )
      expect(comment.status).toBe(400)
      const watch = await send(
        context,
        world.lead,
        'post',
        `${world.base}/issues/${created.body.number}/watchers`,
        {
          userId: accountId,
        },
      )
      expect(watch.status).toBe(400)
    })

    it("ne reçoit aucune notification de mention d'une page", async () => {
      await context.prisma.pageNotification.deleteMany({})
      const written = await send(context, world.admin, 'post', `/api/pages/${pageId}/comments`, {
        body: mentionDoc(accountId),
      })
      expect(written.status).toBe(201)
      expect(
        await context.prisma.pageNotification.count({ where: { recipientId: accountId } }),
      ).toBe(0)

      await joinSpace(context, world.member, 'space-member', space.id)
      const control = await send(context, world.admin, 'post', `/api/pages/${pageId}/comments`, {
        body: mentionDoc(world.member.id),
      })
      expect(control.status).toBe(201)
      expect(
        await context.prisma.pageNotification.count({ where: { recipientId: world.member.id } }),
      ).toBe(1)
    })

    it("n'est pas le responsable d'un projet", async () => {
      const refused = await send(
        context,
        world.admin,
        'patch',
        `/api/projects/${world.projectId}`,
        {
          leadId: accountId,
        },
      )
      expect(refused.status).toBe(400)
    })

    it("ne devient pas observateur de ce qu'il écrit et ne déclenche aucune notification pour lui", async () => {
      const issue = await v1(context, 'post', '/projects/SAISO/tickets', token).send({
        typeId: world.types['Tâche'],
        title: 'Écrit par un compte de service',
      })
      expect(issue.status).toBe(201)
      const key = issue.body.key as string
      expect(
        (
          await v1(context, 'post', `/tickets/${key}/comments`, token).send({
            body: textDoc('Un mot'),
          })
        ).status,
      ).toBe(201)
      expect(await context.prisma.issueWatcher.count({ where: { userId: accountId } })).toBe(0)
      expect(await context.prisma.notification.count({ where: { recipientId: accountId } })).toBe(0)
    })
  })

  describe('il se montre à part', () => {
    it("n'est ni dans les personnes d'un projet ni dans l'annuaire, mais figure dans les membres avec son genre", async () => {
      const people = await send(context, world.admin, 'get', `${world.base}/people`)
      expect(JSON.stringify(people.body)).not.toContain(accountId)

      const members = await send(context, world.admin, 'get', `${world.base}/members`)
      const row = (members.body.members as { principalId: string }[] | undefined)?.find(
        (member) => member.principalId === accountId,
      )
      expect(row).toMatchObject({
        principalType: 'service_account',
        kind: 'service_account',
        name: 'sa-test-iso',
        email: null,
        active: true,
      })
      const human = (members.body.members as { principalId: string; kind: string }[]).find(
        (member) => member.principalId === world.lead.id,
      )
      expect(human?.kind).toBe('person')

      const spaceMembers = await send(
        context,
        world.admin,
        'get',
        `/api/spaces/${space.id}/members`,
      )
      expect(JSON.stringify(spaceMembers.body)).toContain(accountId)
    })
  })

  describe('il ne compte jamais comme dernier détenteur', () => {
    it("laisse le dernier administrateur d'un projet protégé, même avec un compte de service administrateur", async () => {
      await grantToServiceAccount(context, accountId, 'project-admin', {
        projectId: world.projectId,
      })
      const members = await send(context, world.admin, 'get', `${world.base}/members`)
      const adminBinding = (
        members.body.members as { id: string; principalId: string; role: { slug: string } }[]
      ).find(
        (member) => member.principalId === world.admin.id && member.role.slug === 'project-admin',
      )
      expect(adminBinding).toBeDefined()

      const removed = await send(
        context,
        world.admin,
        'delete',
        `${world.base}/members/${adminBinding?.id}`,
      )
      expect(removed.status).toBe(409)
      expect(removed.body.reason).toBe('last_admin')
      const demoted = await send(
        context,
        world.admin,
        'patch',
        `${world.base}/members/${adminBinding?.id}`,
        {
          role: 'project-member',
        },
      )
      expect(demoted.status).toBe(409)
    })

    it("laisse le dernier administrateur d'un espace protégé", async () => {
      const members = await send(context, world.admin, 'get', `/api/spaces/${space.id}/members`)
      const human = (members.body.members as { id: string; principalId: string }[]).find(
        (member) => member.principalId === world.admin.id,
      )
      const removed = await send(
        context,
        world.admin,
        'delete',
        `/api/spaces/${space.id}/members/${human?.id}`,
      )
      expect(removed.status).toBe(409)
      expect(removed.body.reason).toBe('last_admin')
    })

    it("n'est jamais l'unique administrateur : sans personne, le garde refuse", async () => {
      const lone = await newSpace(context, 'SAISOL', world.admin)
      await grantToServiceAccount(context, accountId, 'space-admin', { spaceId: lone.id })
      const row = await context.prisma.roleBinding.findFirstOrThrow({
        where: { scopeId: lone.id, principalType: 'user', principalId: world.admin.id },
      })
      const removed = await send(
        context,
        world.admin,
        'delete',
        `/api/spaces/${lone.id}/members/${row.id}`,
      )
      expect(removed.status).toBe(409)
      await context.prisma.space.deleteMany({ where: { key: 'SAISOL' } })
    })

    it("ne détient jamais de rôle d'instance, même par une ligne écrite dans la base", async () => {
      const role = await roleIdOf(context, 'instance-admin')
      await context.prisma.roleBinding.create({
        data: {
          principalType: 'service_account',
          principalId: accountId,
          roleId: role,
          scopeType: 'instance',
        },
      })
      await context.app.get(AuthzService).bumpVersion()
      expect(
        await context.app.get(AuthzService).instancePermissions({ userId: accountId }),
      ).toEqual([])
      const attempt = await v1(context, 'get', '/projects', token)
      expect(attempt.status).toBe(200)
      expect((await context.app.get(AuthzService).snapshotFor(accountId)).instanceRoles.size).toBe(
        0,
      )
      await context.prisma.roleBinding.deleteMany({
        where: { principalId: accountId, scopeType: 'instance' },
      })
      const stranger = await person(context, `stranger${SUFFIX}`)
      expect(stranger.id).toBeDefined()
    })
  })
})
