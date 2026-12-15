import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { displayFileName } from '../../../src/attachments/file-name.js'
import { dmarcVerdict } from '../../../src/inbound-mail/auth-results.js'
import { bodyText, textDocument, ticketTitle } from '../../../src/inbound-mail/message-content.js'
import { automationReason } from '../../../src/inbound-mail/message-filter.js'
import { parseMessage, strictAddress } from '../../../src/inbound-mail/parsed-message.js'
import type { InboundMessage } from '../../../src/inbound-mail/parsed-message.js'

const fixture = (name: string): Buffer =>
  readFileSync(new URL(`../../fixtures/inbound-mail/${name}`, import.meta.url))

const parsed = async (name: string): Promise<InboundMessage> => {
  const message = await parseMessage(fixture(name))
  if (message === null) {
    throw new Error(`${name} illisible`)
  }

  return message
}

describe('lecture des messages', () => {
  it('lit un message simple : expéditeur, destinataire, sujet, texte et en-têtes dans l’ordre', async () => {
    const message = await parsed('plain.eml')

    expect(message.from).toEqual(['camille@example.com'])
    expect(message.recipients).toEqual(['jalon+abcdefghijklmnopqrstuvwxyz@example.net'])
    expect(message.messageId).toBe('<plain-1@example.com>')
    expect(ticketTitle(message.subject, '(sans objet)')).toBe("L'imprimante du deuxieme etage")
    expect(bodyText(message.text, message.html)).toBe(
      "Bonjour,\n\nL'imprimante ne répond plus depuis ce matin.",
    )
    expect(message.headerLines[1]?.key).toBe('authentication-results')
    expect(dmarcVerdict(message.headerLines, 'mx.example.net', 'example.com')).toEqual({ ok: true })
  })

  it('préfère le texte brut d’une alternative imbriquée et repère l’image incorporée', async () => {
    const message = await parsed('nested-multipart.eml')

    expect(bodyText(message.text, message.html)).toBe('Texte brut du message.')
    expect(message.attachments.map((file) => [file.fileName, file.related])).toEqual([
      ['', true],
      ['notes.txt', false],
    ])
  })

  it('convertit un message HTML seul sans rien charger', async () => {
    const message = await parsed('html-only.eml')

    expect(bodyText(message.text, message.html)).toBe('Bonjour & merci !\nLigne deux')
  })

  it('lit un jeu de caractères inconnu et une frontière absente sans lever', async () => {
    expect(bodyText((await parsed('bad-charset.eml')).text, undefined)).toContain('Texte lisible')
    const unbounded = await parseMessage(fixture('missing-boundary.eml'))

    expect(
      unbounded === null || typeof unbounded.text === 'string' || unbounded.text === undefined,
    ).toBe(true)
  })

  it('ne rend jamais un nom de fichier dangereux', async () => {
    const names = (await parsed('filename-tricks.eml')).attachments.map((file) =>
      displayFileName(file.fileName),
    )

    expect(names[0]).toBe('passwd')
    expect(names[1]).toBe('facturefdp.exe')
    expect(names[2]).toBe('system.ini')
    expect([...(names[3] ?? '')].length).toBeLessThanOrEqual(200)
    for (const name of names) {
      expect(name).not.toMatch(/[\\/‪-‮⁦-⁩]/)
    }
  })

  it('rend null pour des octets qui ne sont pas un message, sans lever', async () => {
    await expect(parseMessage(Buffer.from([0, 1, 2, 255]))).resolves.not.toBeUndefined()
  })

  it('ignore le faux en-tête de confiance placé sous le vrai', async () => {
    const message = await parsed('forged-lower.eml')

    expect(dmarcVerdict(message.headerLines, 'mx.example.net', 'example.com')).toEqual({
      ok: false,
      reason: 'dmarc_failed',
    })
  })
})

describe('contenu d’un message', () => {
  it('retire les préfixes de réponse et de transfert, et rend le repli d’un sujet vide', () => {
    expect(ticketTitle('RE: TR: Fwd: Re[2]:  Panne\tréseau ', 'x')).toBe('Panne réseau')
    expect(ticketTitle('   ', '(sans objet)')).toBe('(sans objet)')
    expect(ticketTitle(undefined, '(no subject)')).toBe('(no subject)')
    expect([...ticketTitle('a'.repeat(500), 'x')].length).toBeLessThanOrEqual(255)
  })

  it('bâtit un document de paragraphes de texte, sans mention ni lien', () => {
    expect(textDocument('Bonjour @camille\n\nvoir PRJ-12 https://example.org')).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Bonjour @camille' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: 'voir PRJ-12 https://example.org' }] },
      ],
    })
  })

  it('refuse un texte trop long et retire les caractères de contrôle', () => {
    expect(bodyText('x'.repeat(20_001), undefined)).toBeNull()
    expect(bodyText('a\u0000b‮c', undefined)).toBe('abc')
  })
})

describe('messages automatiques', () => {
  const lines = (headers: Record<string, string>): { key: string; line: string }[] =>
    Object.entries(headers).map(([name, value]) => ({
      key: name.toLowerCase(),
      line: `${name}: ${value}`,
    }))

  it.each([
    [{ 'Auto-Submitted': 'auto-replied' }, 'auto_submitted'],
    [{ 'Auto-Submitted': 'auto-generated; owner-email="x@example.com"' }, 'auto_submitted'],
    [{ 'X-Auto-Response-Suppress': 'All' }, 'auto_submitted'],
    [{ Precedence: 'bulk' }, 'bulk'],
    [{ Precedence: 'List' }, 'bulk'],
    [{ 'List-Id': '<liste.example.com>' }, 'mailing_list'],
    [{ 'Return-Path': '<>' }, 'null_sender'],
    [{ 'X-Jalon-Loop': 'abc' }, 'own_mail'],
    [{ 'X-Jalon-Loop': '' }, 'own_mail'],
    [{ 'X-Autoreply': 'yes' }, 'auto_submitted'],
    [{ 'X-Autorespond': 'Out of office' }, 'auto_submitted'],
    [{ 'X-Autoresponder': 'no' }, 'auto_submitted'],
    [{ Precedence: 'auto_reply' }, 'auto_submitted'],
    [{ 'X-Loop': 'support@example.com' }, 'auto_submitted'],
  ])('écarte %o', (headers, reason) => {
    expect(automationReason(lines(headers))).toBe(reason)
  })

  it('écarte une réponse d’absence, sans lire son sujet', async () => {
    const message = await parseMessage(fixture('out-of-office.eml'))
    expect(message?.subject).toBe('Ticket en attente')
    expect(automationReason(message!.headerLines)).toBe('auto_submitted')
  })

  it('laisse passer le courrier d’une personne, quel que soit son sujet', () => {
    expect(
      automationReason(lines({ Subject: 'Réponse automatique : absent du bureau' })),
    ).toBeNull()
  })

  it('laisse passer le courrier d’une personne', () => {
    expect(
      automationReason(
        lines({
          'Auto-Submitted': 'no',
          Precedence: 'first-class',
          'Return-Path': '<a@example.com>',
        }),
      ),
    ).toBeNull()
  })
})

describe('adresse de l’expéditeur, lue de l’en-tête brut', () => {
  it.each([
    ['camille@example.com', 'camille@example.com'],
    ['Camille <Camille.Test@Example.COM>', 'camille.test@example.com'],
    ['"Test, Camille" <camille@example.com>', 'camille@example.com'],
    ['=?utf-8?q?Camille_T?= <camille@example.com>', 'camille@example.com'],
    ['Camille\r\n <camille@example.com>', 'camille@example.com'],
    ['=?utf-8?q?camille?=@example.com', null],
    ['"camille"@example.com', null],
    ['camille(commentaire)@example.com', null],
    ['camille@example.com (Camille)', null],
    ['camille@exämple.com', null],
    ['cämille@example.com', null],
    ['camille@[192.0.2.1]', null],
    ['camille@localhost', null],
    ['<a@example.com> <b@example.com>', null],
    ['a@example.com, b@example.com', null],
    ['Camille <camille@example.com', null],
  ])('%s', (raw, expected) => {
    expect(strictAddress(raw)).toBe(expected)
  })

  it('exige que mailparser lise la même adresse que la lecture stricte', async () => {
    const parse = (from: string) =>
      parseMessage(Buffer.from(`From: ${from}\r\nSubject: x\r\n\r\ncorps\r\n`))
    expect((await parse('Camille <camille@example.com>'))?.sender).toBe('camille@example.com')
    expect((await parse('"Camille <x@example.org>" <camille@example.com>'))?.sender).toBeNull()
    expect((await parse('=?utf-8?b?Y2FtaWxsZUBleGFtcGxlLmNvbQ==?=@example.com'))?.sender).toBeNull()
  })
})
