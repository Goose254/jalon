import { describe, expect, it } from 'vitest'

import type { AuthzService } from '../../../src/authz/authz.service.js'
import { hashToken } from '../../../src/crypto/token.js'
import { InboundGate } from '../../../src/inbound-mail/inbound-gate.service.js'
import type { InboundKeyService } from '../../../src/inbound-mail/inbound-key.service.js'
import type { InboundMailRepo, SenderAccount } from '../../../src/inbound-mail/inbound-mail.repo.js'
import type { InboundMailConfig } from '../../../src/inbound-mail/mailbox.js'
import { parseMessage } from '../../../src/inbound-mail/parsed-message.js'
import type { ProjectMailRepo } from '../../../src/inbound-mail/project-mail.repo.js'
import type { RateLimitService } from '../../../src/rate-limit/rate-limit.service.js'

const TOKEN = 'abcdefghijklmnopqrstuvwxyz'
const ACCOUNT: SenderAccount = {
  id: 'u1',
  email: 'camille.test@example.com',
  kind: 'person',
  status: 'active',
  language: 'fr',
}

const CONFIG = {
  host: 'imap.example.net',
  user: 'jalon',
  folder: 'INBOX',
  address: 'jalon@example.net',
  authservId: 'mx.example.net',
} as InboundMailConfig

const gate = new InboundGate(
  {
    senderAccount: (email: string) => Promise.resolve(email === ACCOUNT.email ? ACCOUNT : null),
    messageState: () => Promise.resolve(null),
  } as unknown as InboundMailRepo,
  {
    findByTokenHash: (hash: string) =>
      Promise.resolve(
        hash === hashToken(TOKEN)
          ? { projectId: 'p1', enabled: true, archived: false, projectKey: 'PRJ' }
          : null,
      ),
  } as unknown as ProjectMailRepo,
  { key: null } as unknown as InboundKeyService,
  { can: () => Promise.resolve(true) } as unknown as AuthzService,
  { allow: () => Promise.resolve(true) } as unknown as RateLimitService,
)

/** Décision pour un message dont les en-têtes `From` sont `from`, authentifié pour le domaine `example.com`. */
const decide = async (...from: string[]): Promise<string> => {
  const raw = [
    'Authentication-Results: mx.example.net; dmarc=pass header.from=example.com',
    ...from.map((value) => `From: ${value}`),
    `To: jalon+${TOKEN}@example.net`,
    'Subject: Essai',
    '',
    'Texte.',
    '',
  ].join('\r\n')
  const message = await parseMessage(Buffer.from(raw))
  const result = await gate.check(message!, CONFIG, raw.length, new Date())

  return result.ok ? 'ok' : result.refusal.reason
}

describe('reconnaissance de l’expéditeur', () => {
  it.each([
    ['l’adresse exacte', ['camille.test@example.com'], 'ok'],
    ['un nom affiché quelconque', ['"Quelqu’un d’autre" <camille.test@example.com>'], 'ok'],
    ['un domaine en majuscules', ['camille.test@EXAMPLE.COM'], 'ok'],
    ['une partie locale en majuscules', ['Camille.Test@example.com'], 'ok'],
    ['une étiquette ajoutée', ['camille.test+jalon@example.com'], 'unknown_sender'],
    ['une partie locale voisine', ['camilletest@example.com'], 'unknown_sender'],
    [
      'l’adresse placée dans le nom affiché',
      ['"camille.test@example.com" <autre@example.com>'],
      'unknown_sender',
    ],
    ['deux en-têtes From', ['camille.test@example.com', 'autre@example.com'], 'from_invalid'],
    ['deux adresses dans un From', ['camille.test@example.com, autre@example.com'], 'from_invalid'],
    ['un groupe vide', ['undisclosed-recipients:;'], 'from_invalid'],
    [
      'un mot encodé dans la partie locale',
      ['=?utf-8?q?camille.test?=@example.com'],
      'from_invalid',
    ],
    [
      'un mot encodé dans l’adresse entre chevrons',
      ['Camille <=?utf-8?b?Y2FtaWxsZS50ZXN0?=@example.com>'],
      'from_invalid',
    ],
    ['une partie locale entre guillemets', ['"camille.test"@example.com'], 'from_invalid'],
    ['un commentaire dans l’adresse', ['camille.test(x)@example.com'], 'from_invalid'],
    ['un commentaire après l’adresse', ['camille.test@example.com (Camille)'], 'from_invalid'],
    ['un caractère hors ASCII dans le domaine', ['camille.test@exämple.com'], 'from_invalid'],
    ['un domaine en cyrillique', ['camille.test@ехample.com'], 'from_invalid'],
    ['deux paires de chevrons', ['<a@example.com> <camille.test@example.com>'], 'from_invalid'],
    ['un nom affiché encodé', ['=?utf-8?q?Camille_T?= <camille.test@example.com>'], 'ok'],
  ])('%s', async (_label, from, expected) => {
    expect(await decide(...from)).toBe(expected)
  })

  it('refuse sans From', async () => {
    expect(await decide()).toBe('from_invalid')
  })
})
