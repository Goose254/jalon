import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { InboundMailRepo } from '../../src/inbound-mail/inbound-mail.repo.js'
import { InboundMailService } from '../../src/inbound-mail/inbound-mail.service.js'
import { InboundWriter } from '../../src/inbound-mail/inbound-writer.service.js'
import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import {
  SETTINGS,
  configureInbound,
  createInboundApp,
  instanceAdmin,
  purgeInbound,
  rawMail,
} from '../support/inbound-mail.js'
import type { InboundContext } from '../support/inbound-mail.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@inbound-run.example.test'
const KEYS = ['INR']
const NOW = new Date('2026-12-15T09:00:00Z')
const DAY_MS = 86_400_000

describe('courriel entrant : relève, reprises, verrou, réglages et journal', () => {
  let context: InboundContext
  let world: TicketWorld
  let admin: Person
  let address: string

  beforeAll(async () => {
    context = await createInboundApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    world = await seedTicketWorld(context, SUFFIX, 'INR')
    admin = await instanceAdmin(context, SUFFIX)
    await configureInbound(context, admin)
    address = (
      await send(context, world.admin, 'put', `${world.base}/mail`, {
        enabled: true,
        typeId: null,
        applyTemplate: true,
      })
    ).body.address as string
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    context.mailbox.reset()
    await purgeInbound(context)
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const inbound = (): InboundMailService => context.app.get(InboundMailService)
  const message = (subject = 'Panne'): string =>
    rawMail({
      from: world.member.email,
      to: address,
      subject,
      messageId: `<${subject}@x.example.test>`,
    })

  it('un échec inattendu laisse le message non lu, puis le met de côté après trois essais', async () => {
    vi.spyOn(context.app.get(InboundWriter), 'write').mockRejectedValue(new Error('base absente'))
    context.mailbox.add(message())

    await inbound().run(NOW, true)
    await inbound().run(NOW, true)
    expect(context.mailbox.pending).toHaveLength(1)
    expect(await context.prisma.inboundMailLog.count()).toBe(0)

    await inbound().run(NOW, true)
    expect(context.mailbox.pending).toHaveLength(0)
    expect(context.mailbox.messages[0]).toMatchObject({ flagged: true, removed: false })
    expect(await context.prisma.inboundMailLog.findMany()).toMatchObject([{ outcome: 'failed' }])
  })

  it('un message illisible ne bloque pas les autres et se met de côté après trois relèves', async () => {
    const stuck = context.mailbox.add(message('bloque'))
    context.mailbox.broken.add(stuck)
    context.mailbox.add(message('suivant'))

    await inbound().run(NOW, true)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(1)
    expect(context.mailbox.pending.map((entry) => entry.uid)).toEqual([stuck])

    await inbound().run(NOW, true)
    await inbound().run(NOW, true)
    expect(context.mailbox.pending).toHaveLength(0)
    expect(context.mailbox.messages[0]).toMatchObject({ flagged: true, removed: false })
    expect(await context.prisma.inboundMailLog.count({ where: { outcome: 'failed' } })).toBe(1)
  })

  it('une écriture dont la fin n’a pas été notée n’est jamais refaite : le message est mis de côté', async () => {
    vi.spyOn(context.app.get(InboundMailRepo), 'markDone').mockRejectedValueOnce(
      new Error('base absente'),
    )
    context.mailbox.add(message('interrompu'))

    await inbound().run(NOW, true)
    expect(context.mailbox.pending).toHaveLength(1)
    await inbound().run(NOW, true)
    await inbound().run(NOW, true)

    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(1)
    expect(context.mailbox.pending).toHaveLength(0)
    expect(context.mailbox.messages[0]).toMatchObject({ flagged: true, removed: false })
    expect(await context.prisma.inboundMailLog.findMany()).toMatchObject([
      { outcome: 'failed', reason: 'interrupted', sender: world.member.email },
    ])
  })

  it('cesse de prendre des messages une fois l’échéance de la relève passée', async () => {
    context.mailbox.delayMs = 60
    for (const subject of ['un', 'deux', 'trois']) {
      context.mailbox.add(message(subject))
    }

    expect(await inbound().run(NOW, true, Date.now() - 1)).toBe(0)
    expect(context.mailbox.opened).toBe(1)
    expect(await inbound().run(NOW, true, Date.now() + 50)).toBe(1)
    expect(context.mailbox.pending).toHaveLength(2)
    expect(await inbound().run(NOW, true)).toBe(2)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(3)
  })

  it('un rangement qui échoue n’arrête pas la relève et n’écrit jamais deux fois', async () => {
    context.mailbox.failFinish = true
    context.mailbox.add(message('un'))
    context.mailbox.add(message('deux'))

    await inbound().run(NOW, true)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(2)
    expect(context.mailbox.pending).toHaveLength(2)

    context.mailbox.failFinish = false
    await inbound().run(NOW, true)
    expect(context.mailbox.pending).toHaveLength(0)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(2)
  })

  it('les en-têtes refusés ne retardent pas un message admis', async () => {
    for (let index = 0; index < 25; index += 1) {
      context.mailbox.add(rawMail({ from: `x${index}@stranger.example.test`, to: address }))
    }
    const member = context.mailbox.add(message('membre'))

    await inbound().run(NOW, true)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(1)
    expect(context.mailbox.pending).toHaveLength(0)
    expect(context.mailbox.downloads).toEqual([member])
  })

  it('suit l’intervalle réglé et note la dernière relève', async () => {
    expect(await inbound().run(NOW)).toBe(0)
    expect(context.mailbox.opened).toBe(1)
    await inbound().run(new Date(NOW.getTime() + 60_000))
    expect(context.mailbox.opened).toBe(1)
    await inbound().run(new Date(NOW.getTime() + 5 * 60_000))
    expect(context.mailbox.opened).toBe(2)

    const view = (await send(context, admin, 'get', '/api/admin/inbound-mail')).body
    expect(view.lastPoll).toMatchObject({ result: 'ok', processed: 0 })
  })

  it('note une boîte injoignable sous une classe neutre', async () => {
    context.mailbox.failOpen = Object.assign(new Error(`connexion à ${SETTINGS.host} refusée`), {
      code: 'ECONNREFUSED',
    })
    await inbound().run(NOW, true)

    const view = (await send(context, admin, 'get', '/api/admin/inbound-mail')).body
    expect(view.lastPoll).toMatchObject({ result: 'unreachable' })
    expect(JSON.stringify(view)).not.toContain(SETTINGS.host + ' refusée')
  })

  it('le verrou de la tâche empêche deux relèves simultanées', async () => {
    context.mailbox.delayMs = 300
    for (const subject of ['un', 'deux', 'trois']) {
      context.mailbox.add(message(subject))
    }
    const runner = context.app.get(MaintenanceRunner)

    const results = await Promise.all([
      runner.runJob('mail.inbound', NOW),
      runner.runJob('mail.inbound', NOW),
    ])

    expect(results.map((result) => result.status).sort()).toEqual(['locked', 'ok'])
    expect(context.mailbox.opened).toBe(1)
    expect(await context.prisma.issue.count({ where: { projectId: world.projectId } })).toBe(3)
  })

  it('purge le journal et les empreintes après trente jours', async () => {
    context.mailbox.add(message())
    await inbound().run(NOW, true)
    expect(await context.prisma.inboundMailLog.count()).toBe(1)

    expect(await inbound().prune(new Date(NOW.getTime() + 29 * DAY_MS), 500)).toBe(0)
    const later = new Date(Date.now() + 31 * DAY_MS)
    expect(await inbound().prune(later, 500)).toBe(2)
    expect(await context.prisma.inboundMailLog.count()).toBe(0)
    expect(await context.prisma.inboundMailMessage.count()).toBe(0)
  })

  describe('section de l’administration', () => {
    it('ne rend jamais le mot de passe, et en exige un au premier enregistrement', async () => {
      const view = (await send(context, admin, 'get', '/api/admin/inbound-mail')).body
      expect(view.password).toEqual(expect.objectContaining({ set: true }))
      expect(JSON.stringify(view)).not.toContain(SETTINGS.password)

      await purgeInbound(context)
      const { password: _password, ...withoutPassword } = SETTINGS
      const refused = await send(context, admin, 'put', '/api/admin/inbound-mail', withoutPassword)
      expect(refused.status).toBe(400)
      expect(refused.body.reason).toBe('secret_required')
    })

    it.each([
      ['le serveur', { host: 'autre.mail.example.test' }],
      ['le port', { port: 143, security: 'starttls' }],
      ['l’identifiant', { user: 'autre' }],
    ])('exige le mot de passe quand %s change', async (_label, change) => {
      const { password: _password, ...withoutPassword } = SETTINGS
      const refused = await send(context, admin, 'put', '/api/admin/inbound-mail', {
        ...withoutPassword,
        ...change,
      })
      expect(refused.status).toBe(400)
      expect(refused.body.reason).toBe('secret_required')
      const kept = await send(context, admin, 'put', '/api/admin/inbound-mail', {
        ...withoutPassword,
        intervalMinutes: 10,
      })
      expect(kept.status).toBe(204)
      const view = (await send(context, admin, 'get', '/api/admin/inbound-mail')).body
      expect(view.host.value).toBe(SETTINGS.host)
    })

    it.each([
      ['un port hors bornes', { port: 0 }],
      ['un intervalle trop court', { intervalMinutes: 0 }],
      ['un intervalle trop long', { intervalMinutes: 16 }],
      ['une sécurité en clair', { security: 'none' }],
      ['une adresse étiquetée', { address: 'jalon+x@mail.example.test' }],
      ['une adresse trop longue', { address: 'abcdefghijklmnop@mail.example.test' }],
      ['un identifiant de serveur avec espace', { authservId: 'mx example' }],
      ['un dossier avec joker', { folder: 'INBOX*' }],
    ])('refuse %s', async (_label, change) => {
      const response = await send(context, admin, 'put', '/api/admin/inbound-mail', {
        ...SETTINGS,
        ...change,
      })
      expect(response.status).toBe(400)
    })

    it('essaie la connexion et rend une classe neutre', async () => {
      const ok = await send(context, admin, 'post', '/api/admin/inbound-mail/test')
      expect(ok.body).toEqual({ result: 'ok' })
      context.mailbox.failOpen = Object.assign(new Error('NO [AUTHENTICATIONFAILED]'), {
        authenticationFailed: true,
      })
      const failed = await send(context, admin, 'post', '/api/admin/inbound-mail/test')
      expect(failed.body).toEqual({ result: 'auth_failed' })
    })

    it('liste le journal du plus récent au plus ancien, sans sujet ni corps', async () => {
      context.mailbox.add(message('premier'))
      context.mailbox.add(rawMail({ from: 'x@stranger.example.test', to: address }))
      await inbound().run(NOW, true)

      const page = (await send(context, admin, 'get', '/api/admin/inbound-mail/log')).body
      expect(page.entries).toHaveLength(2)
      expect(page.nextCursor).toBeNull()
      expect(JSON.stringify(page)).not.toContain('premier')
      expect(page.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ outcome: 'accepted', sender: world.member.email }),
          expect.objectContaining({
            outcome: 'refused',
            sender: null,
            senderDomain: 'stranger.example.test',
            reason: 'unknown_sender',
          }),
        ]),
      )
    })
  })

  describe('section du projet', () => {
    it('rend l’adresse, la régénère et refuse un type d’un autre projet ou une sous-tâche', async () => {
      const view = (await send(context, world.admin, 'get', `${world.base}/mail`)).body
      expect(view).toMatchObject({ enabled: true, instanceEnabled: true, address })
      expect(address).toMatch(/^jalon\+[a-z2-7]{26}@mail\.example\.test$/)

      const bad = await send(context, world.admin, 'put', `${world.base}/mail`, {
        enabled: true,
        typeId: world.types['Sous-tâche'],
        applyTemplate: true,
      })
      expect(bad.status).toBe(400)

      const regenerated = await send(context, world.admin, 'post', `${world.base}/mail/regenerate`)
      expect(regenerated.status).toBe(200)
      expect(regenerated.body.address).not.toBe(address)
    })

    it('n’affiche aucune adresse tant que l’adresse de base n’est pas réglée', async () => {
      await purgeInbound(context)
      const view = (await send(context, world.admin, 'get', `${world.base}/mail`)).body
      expect(view).toMatchObject({ address: null, instanceEnabled: false })
    })
  })
})
