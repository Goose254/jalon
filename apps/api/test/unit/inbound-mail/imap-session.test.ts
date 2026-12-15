import { afterEach, describe, expect, it } from 'vitest'

import { imapOpener } from '../../../src/inbound-mail/imap-mailbox.js'
import { classifyMailboxFailure } from '../../../src/inbound-mail/mailbox.js'
import type { InboundMailConfig, MailboxSession } from '../../../src/inbound-mail/mailbox.js'
import { startImapStub } from '../../support/imap-stub.js'
import type { ImapStub, ImapStubOptions } from '../../support/imap-stub.js'
import { createAuthority, issueLeaf } from '../../support/test-ca.js'

const AUTHORITY = createAuthority('Jalon IMAP authority')
const LEAF = issueLeaf(AUTHORITY, { hosts: ['127.0.0.1'] })
const LOOPBACK = { requireHttps: false, allowPrivateNetworks: true }
const open = imapOpener(LOOPBACK, { ca: AUTHORITY.certificatePem })

const mail = (subject: string): string =>
  [
    'From: Camille <camille@example.com>',
    'To: jalon+abcdefghijklmnopqrstuvwxyz@example.net',
    `Subject: ${subject}`,
    `Message-ID: <${subject}@example.com>`,
    '',
    `Corps de ${subject}.`,
    '',
  ].join('\n')

describe('session IMAP réelle contre un serveur de test', () => {
  let stub: ImapStub | null = null
  let session: MailboxSession | null = null

  const start = async (options: Partial<ImapStubOptions> = {}): Promise<ImapStub> => {
    stub = await startImapStub({
      leaf: LEAF,
      mode: 'tls',
      user: 'jalon',
      password: 'secret de la boite',
      ...options,
    })

    return stub
  }

  const config = (
    server: ImapStub,
    change: Partial<InboundMailConfig> = {},
  ): InboundMailConfig => ({
    host: '127.0.0.1',
    port: server.port,
    security: 'tls',
    user: 'jalon',
    password: 'secret de la boite',
    folder: 'INBOX',
    address: 'jalon@example.net',
    authservId: 'mx.example.net',
    intervalMinutes: 5,
    afterProcessing: 'move',
    processedFolder: 'Jalon',
    ...change,
  })

  afterEach(async () => {
    await session?.close().catch(() => undefined)
    session = null
    await stub?.close()
    stub = null
  })

  it('TLS d’emblée : se connecte, lit l’état du dossier, liste par UID avec la taille', async () => {
    const server = await start()
    const first = server.add(mail('un'))
    const second = server.add(mail('deux'))
    server.messages[0]?.flags.add('\\Seen')
    server.add(mail('trois'))
    server.messages[2]?.flags.add('\\Seen')

    session = await open(config(server))
    expect(session.uidValidity).toBe('7')
    expect(await session.status()).toEqual({ messages: 3, unseen: 1 })
    expect(first).toBe(1)
    const entries = await session.unseen(10)
    expect(entries).toEqual([{ uid: second, size: server.messages[1]!.raw.length }])
    expect(server.commands).toContain(`UID FETCH ${second} (UID RFC822.SIZE)`)
    expect(server.folders.has('Jalon')).toBe(true)
  })

  it('lit les en-têtes puis le message sans le marquer lu, puis le range par UID', async () => {
    const server = await start()
    server.add(mail('un'))
    const uid = server.add(mail('deux'))

    session = await open(config(server))
    const headers = (await session.headers(uid)).toString()
    expect(headers).toContain('Subject: deux')
    expect(headers).not.toContain('Corps de deux')
    const source = (await session.source(uid)).toString()
    expect(source).toContain('Corps de deux.')
    expect(server.messages.find((message) => message.uid === uid)?.flags.has('\\Seen')).toBe(false)
    expect(server.commands).toEqual(
      expect.arrayContaining([
        `UID FETCH ${uid} (UID BODY.PEEK[HEADER])`,
        `UID FETCH ${uid} (BODY.PEEK[] UID)`,
      ]),
    )

    await session.finish(uid)
    expect(server.commands).toEqual(
      expect.arrayContaining([`UID STORE ${uid} +FLAGS (\\Seen)`, `UID MOVE ${uid} Jalon`]),
    )
    expect(server.messages.map((message) => [message.folder, message.flags.has('\\Seen')])).toEqual(
      [
        ['INBOX', false],
        ['Jalon', true],
      ],
    )
  })

  it('supprime par UID quand le réglage le demande, et met de côté sans déplacer', async () => {
    const server = await start()
    const kept = server.add(mail('un'))
    const removed = server.add(mail('deux'))

    session = await open(config(server, { afterProcessing: 'delete' }))
    await session.setAside(kept)
    await session.finish(removed)
    expect(server.commands).toEqual(
      expect.arrayContaining([`UID STORE ${kept} +FLAGS (\\Seen \\Flagged)`]),
    )
    expect(server.commands.some((command) => /^(STORE|FETCH|MOVE|EXPUNGE)\b/.test(command))).toBe(
      false,
    )
    expect(server.messages).toHaveLength(1)
    expect(server.messages[0]).toMatchObject({ uid: kept, folder: 'INBOX' })
    expect([...server.messages[0]!.flags].sort()).toEqual(['\\Flagged', '\\Seen'])
  })

  it('un message arrivé pendant la relève garde son UID et attend la suivante', async () => {
    const server = await start()
    const first = server.add(mail('un'))
    session = await open(config(server))
    const listed = await session.unseen(10)
    server.onCommand = (command): void => {
      if (command === 'UID FETCH' && server.onCommand !== null) {
        server.onCommand = null
        server.add(mail('pendant'), 'INBOX')
      }
    }

    expect((await session.headers(first)).toString()).toContain('Subject: un')
    await session.finish(first)
    expect(listed.map((entry) => entry.uid)).toEqual([first])
    const next = await session.unseen(10)
    expect(next).toHaveLength(1)
    expect((await session.headers(next[0]!.uid)).toString()).toContain('Subject: pendant')
  })

  it('se déconnecte proprement, et aussi quand l’ouverture échoue', async () => {
    const server = await start()
    session = await open(config(server))
    await session.close()
    session = null
    expect(server.commands.at(-1)).toBe('LOGOUT')

    const failure = await open(config(server, { folder: 'Absent' })).catch(
      (error: unknown) => error,
    )
    expect(classifyMailboxFailure(failure)).toBe('folder_missing')
    expect(server.commands.at(-1)).toBe('LOGOUT')
  })

  it('un mauvais mot de passe donne une classe neutre', async () => {
    const server = await start()
    const failure = await open(config(server, { password: 'faux' })).catch(
      (error: unknown) => error,
    )
    expect(classifyMailboxFailure(failure)).toBe('auth_failed')
  })

  it('refuse un certificat d’une autre autorité ou d’un autre nom', async () => {
    const stranger = issueLeaf(createAuthority('Autre autorité'), { hosts: ['127.0.0.1'] })
    const server = await start({ leaf: stranger })
    const failure = await open(config(server)).catch((error: unknown) => error)
    expect(classifyMailboxFailure(failure)).toBe('tls_failed')
    expect(server.commands).toEqual([])
    await server.close()

    const otherName = await start({ leaf: issueLeaf(AUTHORITY, { hosts: ['192.0.2.1'] }) })
    const refused = await open(config(otherName)).catch((error: unknown) => error)
    expect(classifyMailboxFailure(refused)).toBe('tls_failed')
    expect(otherName.commands).toEqual([])
  })

  it('STARTTLS : monte en TLS avant de s’identifier', async () => {
    const server = await start({ mode: 'starttls' })
    server.add(mail('un'))
    session = await open(config(server, { security: 'starttls' }))
    expect(await session.status()).toEqual({ messages: 1, unseen: 1 })
    const order = server.commands.map((command) => command.split(' ')[0])
    expect(order.indexOf('STARTTLS')).toBeGreaterThanOrEqual(0)
    expect(order.indexOf('STARTTLS')).toBeLessThan(order.indexOf('LOGIN'))
  })

  it('STARTTLS exigé : refuse un serveur qui ne le propose pas, sans rien envoyer en clair', async () => {
    const server = await start({ mode: 'starttls', offerStartTls: false })
    const failure = await open(config(server, { security: 'starttls' })).catch(
      (error: unknown) => error,
    )
    expect(classifyMailboxFailure(failure)).toBe('tls_failed')
    expect(server.commands.some((command) => command.startsWith('LOGIN'))).toBe(false)
  })

  it('refuse l’adresse de boucle locale sans la politique des tests', async () => {
    const server = await start()
    const closed = imapOpener(
      { requireHttps: true, allowPrivateNetworks: false },
      { ca: AUTHORITY.certificatePem },
    )
    const failure = await closed(config(server)).catch((error: unknown) => error)
    expect(classifyMailboxFailure(failure)).toBe('address_refused')
    expect(server.connections()).toBe(0)
  })
})
