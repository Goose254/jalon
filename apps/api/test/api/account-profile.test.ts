import { readFileSync } from 'node:fs'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import { textDoc } from '../support/content.js'
import { person, send, withInstanceRole } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@profile.example.test'
const KEY = 'PRF'

describe('profil et préférences du compte connecté', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, [KEY])
    await flushTestValkey(context.valkey.client)
  })

  const patch = (who: { cookie: string }, body: object) =>
    call(context, 'patch', '/api/account/profile', who.cookie).send(body)

  it('refuse sans session (401) les routes du profil et des préférences', async () => {
    const routes = [
      ['get', '/api/account/profile'],
      ['patch', '/api/account/profile'],
      ['post', '/api/account/email/change'],
      ['post', '/api/account/email/confirm'],
      ['get', '/api/account/preferences'],
      ['patch', '/api/account/preferences'],
    ] as const
    for (const [method, path] of routes) {
      expect((await call(context, method, path)).status, `${method} ${path}`).toBe(401)
    }
  })

  describe('prénom, nom et nom affiché', () => {
    it('recompose le nom affiché quand le prénom ou le nom change, et le sert partout', async () => {
      const who = await person(context, `ana${SUFFIX}`)

      const first = await patch(who, { firstName: 'Anaïs', lastName: 'Martin' })
      const lastOnly = await patch(who, { lastName: 'Durand' })
      const me = await call(context, 'get', '/api/auth/me', who.cookie)

      expect(first.status).toBe(200)
      expect(first.body).toMatchObject({
        firstName: 'Anaïs',
        lastName: 'Martin',
        displayName: 'Anaïs Martin',
      })
      expect(lastOnly.body.displayName).toBe('Anaïs Durand')
      expect(me.body.displayName).toBe('Anaïs Durand')
      expect(
        (await context.prisma.user.findUniqueOrThrow({ where: { id: who.id } })).displayName,
      ).toBe('Anaïs Durand')
    })

    it('un nom choisi remplace « prénom nom » et ne suit plus les changements ; le vider revient à la composition', async () => {
      const who = await person(context, `bob${SUFFIX}`)
      await patch(who, { firstName: 'Robert', lastName: 'Petit' })

      const chosen = await patch(who, { preferredName: 'Bob' })
      const renamed = await patch(who, { firstName: 'Roberto' })
      const cleared = await patch(who, { preferredName: '' })

      expect(chosen.body).toMatchObject({ displayName: 'Bob', preferredName: 'Bob' })
      expect(renamed.body.displayName).toBe('Bob')
      expect(cleared.body).toMatchObject({ displayName: 'Roberto Petit', preferredName: null })
    })

    it("l'historique et les commentaires montrent le nouveau nom aussitôt : ils lisent le compte, pas une copie", async () => {
      const world = await seedTicketWorld(context, SUFFIX, KEY)
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('Bonjour'),
      })

      await patch(world.member, { firstName: 'Nouveau', lastName: 'Nom' })

      const comments = await send(context, world.lead, 'get', `${world.base}/issues/1/comments`)
      const issue = await send(context, world.lead, 'get', `${world.base}/issues/1`)
      expect(comments.body.comments[0].author.displayName).toBe('Nouveau Nom')
      expect(issue.body.reporter.displayName).toBe('Nouveau Nom')
    })

    it.each([
      ['un prénom vide', { firstName: '' }],
      ['un prénom trop long', { firstName: 'a'.repeat(81) }],
      ['un nom trop long', { lastName: 'a'.repeat(81) }],
      ['un nom choisi trop long', { preferredName: 'a'.repeat(101) }],
      ['un caractère de contrôle', { firstName: 'Ana\u0007' }],
      ['un retour à la ligne', { lastName: 'Ana\nMartin' }],
      ['un contrôle bidirectionnel', { firstName: 'Ana‮txt' }],
      ['un isolat bidirectionnel', { lastName: '⁦Martin' }],
      ['un séparateur de ligne', { preferredName: 'A B' }],
      ['un champ inconnu', { firstName: 'Ana', email: 'autre@example.com' }],
      ['un identifiant de compte', { id: 'x', firstName: 'Ana' }],
      ['un corps vide', {}],
    ])('refuse %s (400)', async (_label, body) => {
      const who = await person(context, `val${SUFFIX}`)

      expect((await patch(who, body)).status).toBe(400)
      expect(
        (await context.prisma.user.findUniqueOrThrow({ where: { id: who.id } })).firstName,
      ).toBe('')
    })
  })

  describe('intitulé et couleur', () => {
    it("pose et efface l'intitulé, borné ; accepte un nom de couleur de la palette, jamais une valeur libre", async () => {
      const who = await person(context, `job${SUFFIX}`)

      const set = await patch(who, { jobTitle: 'Cheffe de projet', avatarColor: 'ok' })
      const long = await patch(who, { jobTitle: 'a'.repeat(81) })
      const hex = await patch(who, { avatarColor: '#ff0000' })
      const unknown = await patch(who, { avatarColor: 'violet' })
      const cleared = await patch(who, { jobTitle: '', avatarColor: null })

      expect(set.body).toMatchObject({ jobTitle: 'Cheffe de projet', avatarColor: 'ok' })
      expect([long.status, hex.status, unknown.status]).toEqual([400, 400, 400])
      expect(cleared.body).toMatchObject({ jobTitle: null, avatarColor: null })
    })

    it('la session expose la couleur choisie', async () => {
      const who = await person(context, `col${SUFFIX}`)
      await patch(who, { avatarColor: 'danger' })

      expect((await call(context, 'get', '/api/auth/me', who.cookie)).body.avatarColor).toBe(
        'danger',
      )
    })
  })

  describe('résumé en lecture seule', () => {
    it("dit les méthodes de connexion, l'ancienneté et les rôles d'instance, sans secret", async () => {
      const account = await signedIn(context, `sum${SUFFIX}`)
      await context.prisma.externalIdentity.create({
        data: { userId: account.userId, provider: 'gitlab', subject: 'sum-1', username: 'sum' },
      })

      const view = await call(context, 'get', '/api/account/profile', account.session)

      expect(view.status).toBe(200)
      expect(view.body.signIn).toEqual({
        password: true,
        authenticator: true,
        passkeys: 0,
        provider: { linked: true, username: 'sum' },
      })
      expect(view.body.email).toBe(`sum${SUFFIX}`)
      expect(Number.isNaN(Date.parse(view.body.memberSince as string))).toBe(false)
      expect(view.body.instanceRoles).toEqual([])
      expect(JSON.stringify(view.body)).not.toMatch(/secret|hash|recovery/i)
      expect(view.body.emailChange).toBe('available')
    })

    it("liste le rôle d'instance quand il y en a un", async () => {
      const who = await withInstanceRole(context, `role${SUFFIX}`, 'project-creator')

      const view = await call(context, 'get', '/api/account/profile', who.cookie)

      expect(view.body.instanceRoles).toHaveLength(1)
    })

    it("chaque personne ne lit et ne change que le sien : aucune route ne prend d'identifiant de compte", async () => {
      const one = await person(context, `one${SUFFIX}`)
      const two = await person(context, `two${SUFFIX}`)

      await patch(one, { firstName: 'Un', jobTitle: 'Premier' })
      await patch(two, { firstName: 'Deux' })

      const readOne = await call(context, 'get', '/api/account/profile', one.cookie)
      const readTwo = await call(context, 'get', '/api/account/profile', two.cookie)
      expect(readOne.body).toMatchObject({ firstName: 'Un', jobTitle: 'Premier' })
      expect(readTwo.body).toMatchObject({ firstName: 'Deux', jobTitle: null })
      expect(readTwo.body.email).toBe(`two${SUFFIX}`)
      expect(JSON.stringify(readTwo.body)).not.toContain(`one${SUFFIX}`)
    })
  })

  describe('préférences', () => {
    it("reprennent l'instance par défaut, se changent une à une et se remettent à l'instance par null", async () => {
      const who = await person(context, `pref${SUFFIX}`)
      const read = () => call(context, 'get', '/api/account/preferences', who.cookie)

      expect((await read()).body).toEqual({
        timeZone: null,
        dateFormat: null,
        theme: null,
        startPage: 'home',
        projectEntryTab: 'project',
        fontScale: null,
        density: null,
        shortcutsEnabled: null,
        language: 'fr',
      })
      const changed = await call(context, 'patch', '/api/account/preferences', who.cookie).send({
        timeZone: 'America/Toronto',
        dateFormat: 'short',
        theme: 'dark',
        startPage: 'my_tickets',
        projectEntryTab: 'backlog',
        fontScale: 'large',
        density: 'airy',
        shortcutsEnabled: false,
        language: 'en',
      })
      const me = await call(context, 'get', '/api/auth/me', who.cookie)
      const reset = await call(context, 'patch', '/api/account/preferences', who.cookie).send({
        timeZone: null,
        dateFormat: null,
      })

      expect(changed.body).toEqual({
        timeZone: 'America/Toronto',
        dateFormat: 'short',
        theme: 'dark',
        startPage: 'my_tickets',
        projectEntryTab: 'backlog',
        fontScale: 'large',
        density: 'airy',
        shortcutsEnabled: false,
        language: 'en',
      })
      expect(me.body.preferences).toEqual(changed.body)
      expect(reset.body).toMatchObject({ timeZone: null, dateFormat: null, theme: 'dark' })
      const back = await call(context, 'patch', '/api/account/preferences', who.cookie).send({
        fontScale: null,
        density: null,
        shortcutsEnabled: null,
      })
      expect(back.body).toMatchObject({ fontScale: null, density: null, shortcutsEnabled: null })
    })

    it("suivent l'onglet du projet ou un onglet précis, au choix", async () => {
      const who = await person(context, `entry${SUFFIX}`)
      const set = (projectEntryTab: string) =>
        call(context, 'patch', '/api/account/preferences', who.cookie).send({ projectEntryTab })

      expect((await set('board')).body).toMatchObject({ projectEntryTab: 'board' })
      expect((await set('project')).body).toMatchObject({ projectEntryTab: 'project' })
    })

    it.each([
      ['un fuseau inconnu', { timeZone: 'Mars/Olympus' }],
      ['un format inconnu', { dateFormat: 'full' }],
      ['un thème inconnu', { theme: 'sepia' }],
      ['une page de départ inconnue', { startPage: 'ailleurs' }],
      ["un onglet d'ouverture inconnu", { projectEntryTab: 'parametres' }],
      ['une taille de texte inconnue', { fontScale: 'enorme' }],
      ['une densité inconnue', { density: 'dense' }],
      ['des raccourcis qui ne sont pas un booléen', { shortcutsEnabled: 'oui' }],
      ['une langue inconnue', { language: 'de' }],
      ['une langue nulle', { language: null }],
      ['un champ inconnu', { locale: 'en' }],
      ['un corps vide', {}],
    ])('refuse %s (400)', async (_label, body) => {
      const who = await person(context, `bad${SUFFIX}`)

      expect(
        (await call(context, 'patch', '/api/account/preferences', who.cookie).send(body)).status,
      ).toBe(400)
    })
  })

  describe('migration des noms existants', () => {
    // Rejoue l'instruction de la migration sur les seuls comptes de ce test.
    const backfill = async (): Promise<void> => {
      const sql = readFileSync(
        new URL(
          '../../prisma/migrations/20261202100000_account_profile/migration.sql',
          import.meta.url,
        ),
        'utf8',
      )
      const start = sql.indexOf('UPDATE "user"')
      const statement = sql.slice(start, sql.indexOf(';', start))
      await context.prisma.$executeRawUnsafe(`${statement} WHERE "email" LIKE '%${SUFFIX}'`)
    }

    it('coupe un nom de deux mots en prénom et nom, et met tout autre nom dans le prénom', async () => {
      const names = ['Jean Martin', 'Madonna', 'Anne Marie Dupont', '  Léa   Roy  ']
      const ids: string[] = []
      for (const [index, displayName] of names.entries()) {
        const user = await context.prisma.user.create({
          data: { email: `old${index}${SUFFIX}`, displayName, status: 'active' },
        })
        ids.push(user.id)
      }

      await backfill()

      const rows = await context.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { displayName: true, firstName: true, lastName: true },
        orderBy: { email: 'asc' },
      })
      expect(rows.map((row) => [row.displayName, row.firstName, row.lastName])).toEqual([
        ['Jean Martin', 'Jean', 'Martin'],
        ['Madonna', 'Madonna', ''],
        ['Anne Marie Dupont', 'Anne Marie Dupont', ''],
        ['  Léa   Roy  ', 'Léa', 'Roy'],
      ])
    })
  })
})
