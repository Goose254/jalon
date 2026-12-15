import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { InboundKeyService } from '../../src/inbound-mail/inbound-key.service.js'
import { InboundMailService } from '../../src/inbound-mail/inbound-mail.service.js'
import { clearStoredFiles } from '../support/content.js'
import {
  BASE_ADDRESS,
  TRUSTED_ID,
  configureInbound,
  createInboundApp,
  instanceAdmin,
  purgeInbound,
  rawMail,
  textPart,
} from '../support/inbound-mail.js'
import type { InboundContext } from '../support/inbound-mail.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@inbound.example.test'
const KEYS = ['INM']
const NOW = new Date('2026-12-15T09:00:00Z')

describe('courriel entrant : messages acceptés et refusés', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'INM')
    admin = await instanceAdmin(context, SUFFIX)
    await configureInbound(context, admin)
    const saved = await send(context, world.admin, 'put', `${world.base}/mail`, {
      enabled: true,
      typeId: null,
      applyTemplate: true,
    })
    expect(saved.status).toBe(200)
    address = saved.body.address as string
    context.mail.sent.length = 0
  })

  afterEach(async () => {
    context.mailbox.reset()
    await purgeInbound(context)
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
    await clearStoredFiles()
  })

  const run = (): Promise<number> => context.app.get(InboundMailService).run(NOW, true)
  const log = () =>
    context.prisma.inboundMailLog.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
  const issues = () =>
    context.prisma.issue.findMany({
      where: { projectId: world.projectId },
      orderBy: { number: 'asc' },
    })

  /** Dépose un message, relève la boîte et rend la seule ligne de journal écrite. */
  const deliver = async (raw: string, size?: number) => {
    context.mailbox.add(raw, size)
    await run()
    const rows = await log()
    expect(rows).toHaveLength(1)

    return rows[0]!
  }

  const expectRefused = async (raw: string, reason: string, size?: number) => {
    const before = (await issues()).length
    const comments = await context.prisma.issueComment.count()
    const row = await deliver(raw, size)
    expect(row).toMatchObject({ outcome: 'refused', reason })
    expect(await issues()).toHaveLength(before)
    expect(await context.prisma.issueComment.count()).toBe(comments)
    expect(context.mailbox.pending).toHaveLength(0)

    return row
  }

  describe('acceptés', () => {
    it('crée un ticket au nom de la personne, avec l’origine courriel et une confirmation', async () => {
      const row = await deliver(
        rawMail({
          from: world.member.email,
          to: address,
          subject: 'RE: Fwd: Imprimante en panne',
          body: 'Bonjour,\n\nElle ne répond plus.',
          parts: [textPart('journal.txt')],
        }),
      )

      expect(row).toMatchObject({ outcome: 'accepted', sender: world.member.email, kind: 'ticket' })
      const [issue] = await issues()
      expect(issue).toMatchObject({ title: 'Imprimante en panne', reporterId: world.member.id })
      const history = (
        await send(context, world.admin, 'get', `${world.base}/issues/${issue!.number}/history`)
      ).body.changes as { field: string; origin?: unknown; actor: { id: string } | null }[]
      expect(history.find((change) => change.field === 'created')).toMatchObject({
        origin: { kind: 'mail' },
        actor: { id: world.member.id },
      })
      expect(await context.prisma.issueAttachment.count({ where: { issueId: issue!.id } })).toBe(1)
      expect(
        await context.prisma.domainEventOutbox.count({
          where: { projectId: world.projectId, name: 'issue.created' },
        }),
      ).toBe(1)
      expect(context.mail.sent.map((mail) => mail.to)).toEqual([world.member.email])
      expect(context.mail.sent[0]?.text).toContain(`INM-${issue!.number}`)
      expect(context.mail.sent[0]?.headers?.['Auto-Submitted']).toBe('auto-replied')
    })

    it('une réponse à une notification devient un commentaire de son destinataire', async () => {
      const created = await createIssue(context, world, world.admin)
      const issueId = created.body.id as string
      const replyTo = await context.app
        .get(InboundKeyService)
        .replyTo(world.member.id, issueId, NOW)
      expect(replyTo).toMatch(/^jalon\+r\.[a-z2-7]+@mail\.example\.test$/)

      const row = await deliver(
        rawMail({
          from: world.member.email,
          to: replyTo!,
          subject: 'Re: [INM-1] Ticket',
          body: 'Je m’en occupe.\n\nLe lun. 14 déc. 2026, Jalon a écrit :\n> Ancien texte',
        }),
      )

      expect(row).toMatchObject({ outcome: 'accepted', kind: 'reply' })
      const comments = await context.prisma.issueComment.findMany({ where: { issueId } })
      expect(comments).toHaveLength(1)
      expect(comments[0]).toMatchObject({ authorId: world.member.id })
      expect(JSON.stringify(comments[0]?.body)).toContain('Je m’en occupe.')
      expect(JSON.stringify(comments[0]?.body)).not.toContain('Ancien texte')
      const listed = (
        await send(
          context,
          world.admin,
          'get',
          `${world.base}/issues/${created.body.number}/comments`,
        )
      ).body.comments as { origin?: unknown }[]
      expect(listed[0]?.origin).toEqual({ kind: 'mail' })
    })

    it('les notifications portent l’adresse de réponse seulement quand la relève est activée', async () => {
      const keys = context.app.get(InboundKeyService)
      expect(await keys.replyTo(world.member.id, world.projectId, NOW)).toBeDefined()
      await configureInbound(context, admin, { enabled: false })
      expect(await keys.replyTo(world.member.id, world.projectId, NOW)).toBeUndefined()
    })
  })

  describe('refusés, sans rien envoyer à qui n’a pas de compte', () => {
    const from = (who: Person | string, extra: Partial<Parameters<typeof rawMail>[0]> = {}) =>
      rawMail({ from: typeof who === 'string' ? who : who.email, to: address, ...extra })

    it('sans en-tête du serveur de confiance', async () => {
      await expectRefused(from(world.member, { auth: null }), 'auth_missing')
    })

    it('quand DMARC échoue ou que seul SPF passe', async () => {
      await expectRefused(
        from(world.member, {
          auth: `${TRUSTED_ID}; spf=pass; dmarc=fail header.from=inbound.example.test`,
        }),
        'dmarc_failed',
      )
    })

    it('quand l’expéditeur a glissé un faux en-tête sous celui du serveur', async () => {
      await expectRefused(
        from(world.member, {
          auth: `${TRUSTED_ID}; dmarc=fail header.from=inbound.example.test`,
          headers: [
            'Received: from attacker.example.org by relay.example.org',
            `Authentication-Results: ${TRUSTED_ID}; dmarc=pass header.from=inbound.example.test`,
          ],
        }),
        'dmarc_failed',
      )
    })

    it('d’un expéditeur inconnu : seul son domaine est gardé, aucun courrier ne part', async () => {
      const row = await expectRefused(from('inconnu@stranger.example.test'), 'unknown_sender')
      expect(row).toMatchObject({ sender: null, senderDomain: 'stranger.example.test' })
      expect(context.mail.sent).toEqual([])
    })

    it.each([
      ['un invité', { kind: 'guest' as const, status: 'active' as const }],
      ['un compte de service', { kind: 'service_account' as const, status: 'active' as const }],
      ['un compte désactivé', { kind: 'person' as const, status: 'deactivated' as const }],
      ['un compte invité non activé', { kind: 'person' as const, status: 'invited' as const }],
    ])('de %s', async (_label, account) => {
      const email = `autre${SUFFIX}`
      await context.prisma.user.create({ data: { email, displayName: 'Autre', ...account } })
      await expectRefused(from(email), 'account_ineligible')
      expect(context.mail.sent).toEqual([])
    })

    it('sans le droit de créer, avec une explication limitée à une par heure', async () => {
      await expectRefused(from(world.viewer), 'no_permission')
      context.mailbox.add(from(world.viewer))
      await run()
      expect(context.mail.sent.map((mail) => mail.to)).toEqual([world.viewer.email])
    })

    it('quand le projet a coupé son adresse', async () => {
      await send(context, world.admin, 'put', `${world.base}/mail`, {
        enabled: false,
        typeId: null,
        applyTemplate: true,
      })
      await expectRefused(from(world.member), 'project_disabled')
    })

    it('quand la relève de l’instance est coupée, rien n’est relevé', async () => {
      await configureInbound(context, admin, { enabled: false })
      context.mailbox.add(from(world.member))
      expect(await run()).toBe(0)
      expect(context.mailbox.opened).toBe(0)
      expect(context.mailbox.pending).toHaveLength(1)
    })

    it('à une adresse régénérée, à l’adresse de base seule ou à deux projets', async () => {
      const regenerated = await send(context, world.admin, 'post', `${world.base}/mail/regenerate`)
      expect(regenerated.body.address).not.toBe(address)
      await expectRefused(from(world.member), 'unknown_token')
      await purgeInbound(context)
      await configureInbound(context, admin)
      await expectRefused(from(world.member, { to: BASE_ADDRESS }), 'no_target')
    })

    it('une réponse liée à un autre compte, ou expirée', async () => {
      const created = await createIssue(context, world, world.admin)
      const keys = context.app.get(InboundKeyService)
      const forOther = await keys.replyTo(world.otherMember.id, created.body.id as string, NOW)
      await expectRefused(from(world.member, { to: forOther! }), 'token_invalid')
      await purgeInbound(context)
      await configureInbound(context, admin)
      const old = await keys.replyTo(
        world.member.id,
        created.body.id as string,
        new Date('2026-10-01T00:00:00Z'),
      )
      await expectRefused(from(world.member, { to: old! }), 'token_expired')
    })

    it.each([
      ['Auto-Submitted: auto-replied', 'auto_submitted'],
      ['Precedence: bulk', 'bulk'],
      ['List-Id: <liste.example.test>', 'mailing_list'],
      ['X-Jalon-Loop: 0123', 'own_mail'],
      ['X-Autoreply: yes', 'auto_submitted'],
      ['Precedence: auto_reply', 'auto_submitted'],
      ['X-Loop: quelque.example.test', 'auto_submitted'],
    ])('un message automatique (%s)', async (header, reason) => {
      await expectRefused(from(world.member, { headers: [header] }), reason)
    })

    it('un message déjà traité', async () => {
      const raw = from(world.member, { messageId: '<double@inbound.example.test>' })
      context.mailbox.add(raw)
      context.mailbox.add(raw)
      await run()
      expect((await log()).map((row) => row.outcome + ':' + String(row.reason))).toEqual([
        'accepted:null',
        'refused:duplicate',
      ])
      expect(await issues()).toHaveLength(1)
    })

    it('un inconnu ne peut pas réserver d’avance le Message-ID d’un membre', async () => {
      const messageId = '<reserve@inbound.example.test>'
      context.mailbox.add(from('inconnu@stranger.example.test', { messageId }))
      context.mailbox.add(from(world.member, { messageId }))
      await run()
      expect((await log()).map((row) => row.outcome + ':' + String(row.reason))).toEqual([
        'refused:unknown_sender',
        'accepted:null',
      ])
    })

    it('un message sans Message-ID, relayé deux fois, ne donne qu’un ticket', async () => {
      const raw = from(world.member).replace(/^Message-ID: .*\n/m, '')
      context.mailbox.add(`Received: from relay-a.example.test by ${TRUSTED_ID}\n${raw}`)
      context.mailbox.add(
        `Received: from relay-b.example.test by ${TRUSTED_ID}\nX-Trace: autre passage\n${raw}`,
      )
      await run()
      expect((await log()).map((row) => row.outcome + ':' + String(row.reason))).toEqual([
        'accepted:null',
        'refused:duplicate',
      ])
      expect(await issues()).toHaveLength(1)
    })

    it('un message sans Message-ID au corps différent est un autre message', async () => {
      const raw = from(world.member).replace(/^Message-ID: .*\n/m, '')
      context.mailbox.add(raw)
      context.mailbox.add(raw.replace('ne répond plus', 'répond de nouveau'))
      await run()
      expect(await issues()).toHaveLength(2)
    })

    it('un message trop gros, sans le télécharger', async () => {
      await expectRefused(from(world.member), 'too_large', 11 * 1024 * 1024)
      expect(context.mailbox.downloads).toEqual([])
    })

    it('un expéditeur non authentifié n’est jamais téléchargé', async () => {
      context.mailbox.add(from(world.member, { auth: null }))
      context.mailbox.add(from('inconnu@stranger.example.test'))
      await run()
      expect((await log()).map((row) => row.reason)).toEqual(['auth_missing', 'unknown_sender'])
      expect(context.mailbox.pending).toHaveLength(0)
      expect(context.mailbox.downloads).toEqual([])
    })

    it('une adresse d’expéditeur encodée ou entre guillemets', async () => {
      const [local, domain] = world.member.email.split('@')
      await expectRefused(from(`"${local ?? ''}"@${domain ?? ''}`), 'from_invalid')
    })

    it('au-delà de la limite par compte, une seule ligne de journal', async () => {
      for (let index = 0; index < 22; index += 1) {
        context.mailbox.add(from(world.member, { subject: `Ticket ${index}` }))
      }
      await run()
      await run()
      const rows = await log()
      expect(rows.filter((row) => row.outcome === 'accepted')).toHaveLength(20)
      expect(rows.filter((row) => row.reason === 'rate_limited')).toHaveLength(1)
      expect(context.mailbox.pending).toHaveLength(0)
    })
  })
})
