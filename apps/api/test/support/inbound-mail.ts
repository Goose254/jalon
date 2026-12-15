/*
 * Outils des tests du courriel entrant : une application dont la boîte IMAP est remplacée par une boîte en mémoire,
 * l'écriture de messages bruts et le réglage de la section de l'instance par sa route.
 */

// -- Imports bibliothèques --
import { Test } from '@nestjs/testing'
import { expect } from 'vitest'

// -- Imports internes --
import { FakeMailTransport } from './accounts.js'
import type { AccountsContext } from './accounts.js'
import { grantInstanceAdmin } from './authz.js'
import { person, send } from './people.js'
import type { Person } from './people.js'
import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { InvitationService } from '../../src/identity/invitation.service.js'
import { MAILBOX_OPENER } from '../../src/inbound-mail/mailbox.js'
import type { MailboxSession } from '../../src/inbound-mail/mailbox.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { SettingsService } from '../../src/settings/settings.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'

export const BASE_ADDRESS = 'jalon@mail.example.test'
export const TRUSTED_ID = 'mx.example.test'

type StoredMessage = {
  uid: number
  raw: Buffer
  size: number
  seen: boolean
  flagged: boolean
  removed: boolean
}

/** Boîte en mémoire : ce que la relève lit, marque, déplace et met de côté. */
export class FakeMailbox {
  messages: StoredMessage[] = []
  opened = 0
  failOpen: Error | null = null
  /** Délai de chaque lecture de message, pour tenir une relève ouverte pendant qu'une autre essaie. */
  delayMs = 0
  /** Messages dont la lecture échoue toujours, comme un message que le serveur ne sait pas rendre. */
  broken = new Set<number>()
  /** Rangements qui échouent, pour vérifier qu'un échec de rangement n'arrête pas la relève. */
  failFinish = false
  /** UID des messages téléchargés en entier, dans l'ordre. */
  downloads: number[] = []
  private next = 1

  add(raw: string | Buffer, size?: number): number {
    const bytes = typeof raw === 'string' ? Buffer.from(raw.replace(/\r?\n/g, '\r\n')) : raw
    const uid = this.next++
    this.messages.push({
      uid,
      raw: bytes,
      size: size ?? bytes.length,
      seen: false,
      flagged: false,
      removed: false,
    })

    return uid
  }

  reset(): void {
    this.messages = []
    this.opened = 0
    this.failOpen = null
    this.delayMs = 0
    this.broken = new Set()
    this.failFinish = false
    this.downloads = []
  }

  get pending(): StoredMessage[] {
    return this.messages.filter((message) => !message.seen && !message.removed)
  }

  session(): MailboxSession {
    const find = (uid: number): StoredMessage => {
      const found = this.messages.find((message) => message.uid === uid)
      if (found === undefined) {
        throw new Error('message absent')
      }

      return found
    }
    const wait = async (uid: number): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs))
      if (this.broken.has(uid)) {
        throw new Error('lecture impossible')
      }
    }

    return {
      uidValidity: '1',
      status: () =>
        Promise.resolve({ messages: this.messages.length, unseen: this.pending.length }),
      unseen: (limit) =>
        Promise.resolve(
          this.pending.slice(0, limit).map((message) => ({ uid: message.uid, size: message.size })),
        ),
      headers: async (uid) => {
        await wait(uid)
        const raw = find(uid).raw.toString('latin1')
        const end = raw.indexOf('\r\n\r\n')

        return Buffer.from(end === -1 ? raw : raw.slice(0, end + 4), 'latin1')
      },
      source: async (uid) => {
        await wait(uid)
        this.downloads.push(uid)

        return find(uid).raw
      },
      finish: (uid) => {
        if (this.failFinish) {
          return Promise.reject(new Error('rangement impossible'))
        }
        find(uid).seen = true
        find(uid).removed = true

        return Promise.resolve()
      },
      setAside: (uid) => {
        find(uid).seen = true
        find(uid).flagged = true

        return Promise.resolve()
      },
      close: () => Promise.resolve(),
    }
  }
}

export type InboundContext = AccountsContext & { mailbox: FakeMailbox }

export const createInboundApp = async (): Promise<InboundContext> => {
  const mail = new FakeMailTransport()
  const mailbox = new FakeMailbox()
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .overrideProvider(MAILBOX_OPENER)
    .useValue(() => {
      if (mailbox.failOpen !== null) {
        return Promise.reject(mailbox.failOpen)
      }
      mailbox.opened += 1

      return Promise.resolve(mailbox.session())
    })
    .compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()

  return {
    app,
    prisma: app.get(PrismaService),
    valkey: app.get(ValkeyService),
    mail,
    mailbox,
    invitations: app.get(InvitationService),
    server: () => app.getHttpServer(),
  }
}

/** L'administrateur de l'instance des tests, qui règle la section par sa route. */
export const instanceAdmin = async (context: AccountsContext, suffix: string): Promise<Person> => {
  const admin = await person(context, `instance${suffix}`)
  await grantInstanceAdmin(context.prisma, admin.id)

  return admin
}

export const SETTINGS = {
  enabled: true,
  host: 'imap.mail.example.test',
  port: 993,
  security: 'tls',
  user: 'jalon',
  password: 'mot de passe de la boite',
  folder: 'INBOX',
  address: BASE_ADDRESS,
  authservId: TRUSTED_ID,
  intervalMinutes: 5,
  afterProcessing: 'move',
  processedFolder: 'Jalon',
} as const

export const configureInbound = async (
  context: AccountsContext,
  admin: Person,
  overrides: Record<string, unknown> = {},
): Promise<void> => {
  const response = await send(context, admin, 'put', '/api/admin/inbound-mail', {
    ...SETTINGS,
    ...overrides,
  })
  expect(response.status, JSON.stringify(response.body)).toBe(204)
}

/** Retire les réglages, le journal et les empreintes écrits par les tests. */
export const purgeInbound = async (context: AccountsContext): Promise<void> => {
  await context.prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'mailIn.' } } })
  await context.prisma.inboundMailLog.deleteMany({})
  await context.prisma.inboundMailMessage.deleteMany({})
  await context.prisma.inboundMailPoll.deleteMany({})
  await context.app.get(SettingsService).invalidate()
}

export type RawMail = {
  from?: string | string[]
  to: string
  subject?: string
  body?: string
  messageId?: string
  /** Valeur de l'en-tête de confiance ; `null` : aucun. Par défaut, DMARC passe pour le domaine de `from`. */
  auth?: string | null
  headers?: string[]
  /** Parties jointes déjà écrites, chacune avec ses en-têtes. */
  parts?: string[]
}

let counter = 0

/** Un message brut tel que le serveur de confiance le dépose. */
export const rawMail = (mail: RawMail): string => {
  counter += 1
  const from = Array.isArray(mail.from) ? mail.from : [mail.from ?? '']
  const domain = (from[0] ?? '').split('@')[1] ?? 'example.test'
  const auth =
    mail.auth === undefined
      ? `${TRUSTED_ID}; spf=pass smtp.mailfrom=${domain}; dmarc=pass header.from=${domain}`
      : mail.auth
  const head = [
    ...(auth === null ? [] : [`Authentication-Results: ${auth}`]),
    `Received: from relay.example.test by ${TRUSTED_ID}; Tue, 15 Dec 2026 09:00:00 +0000`,
    `Return-Path: <${from[0] ?? ''}>`,
    ...from.map((address) => `From: ${address}`),
    `To: ${mail.to}`,
    `Subject: ${mail.subject ?? 'Panne de l imprimante'}`,
    `Message-ID: ${mail.messageId ?? `<m${counter}.${Date.now()}@example.test>`}`,
    'Date: Tue, 15 Dec 2026 09:00:00 +0000',
    'MIME-Version: 1.0',
    ...(mail.headers ?? []),
  ]
  const body = mail.body ?? 'L imprimante du couloir ne répond plus.'
  if (mail.parts === undefined) {
    return [...head, 'Content-Type: text/plain; charset=utf-8', '', body, ''].join('\n')
  }

  return [
    ...head,
    'Content-Type: multipart/mixed; boundary="part"',
    '',
    '--part',
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
    ...mail.parts.flatMap((part) => ['--part', part]),
    '--part--',
    '',
  ].join('\n')
}

/** Une pièce jointe de texte. */
export const textPart = (name: string, content = 'contenu'): string =>
  [
    'Content-Type: text/plain; charset=utf-8',
    `Content-Disposition: attachment; filename="${name}"`,
    '',
    content,
  ].join('\n')
