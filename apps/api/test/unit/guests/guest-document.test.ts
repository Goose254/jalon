import { describe, expect, it } from 'vitest'

import {
  guestCommentDocument,
  guestPageDocument,
  guestRenderOptions,
  guestTicketDocument,
  isInternalHref,
  normalHost,
} from '../../../src/guests/guest-document.js'
import { messagesFor } from '../../../src/i18n/messages.js'

const OPTIONS = guestRenderOptions('https://jalon.example.org', messagesFor('fr'), 'ABC-1')
const HOSTS: ReadonlySet<string> = new Set([normalHost('jalon.example.org')])

const paragraph = (...content: object[]): object => ({
  type: 'doc',
  content: [{ type: 'paragraph', content }],
})

const linked = (text: string, href: string): object => ({
  type: 'text',
  text,
  marks: [{ type: 'bold' }, { type: 'link', attrs: { href } }],
})

describe("rendu d'un document pour un invité", () => {
  it('rend mentions, autres tickets et pages en libellés neutres, sans nom ni identifiant', () => {
    const rendered = guestTicketDocument(
      paragraph(
        {
          type: 'mention',
          attrs: { userId: '0190e1a0-0000-7000-8000-000000000001', label: 'Camille' },
        },
        { type: 'issueRef', attrs: { key: 'ABC-7' } },
        { type: 'issueRef', attrs: { key: 'ABC-1' } },
        { type: 'pageRef', attrs: { pageId: '0190e1a0-0000-7000-8000-000000000002' } },
      ),
      OPTIONS,
    )

    expect(rendered).toEqual(
      paragraph(
        { type: 'text', text: "un membre de l'équipe" },
        { type: 'text', text: 'un autre ticket' },
        { type: 'text', text: 'ABC-1' },
        { type: 'text', text: 'page interne' },
      ),
    )
    expect(JSON.stringify(rendered)).not.toMatch(/0190e1a0|Camille|ABC-7/)
  })

  it("rend les libellés dans la langue de l'invité ; une page ne garde aucune clé", () => {
    const english = guestRenderOptions('https://jalon.example.org', messagesFor('en'), null)
    const rendered = guestPageDocument(
      paragraph(
        {
          type: 'mention',
          attrs: { userId: '0190e1a0-0000-7000-8000-000000000001', label: 'Camille' },
        },
        { type: 'issueRef', attrs: { key: 'ABC-1' } },
      ),
      english,
    )

    expect(rendered).toEqual(
      paragraph({ type: 'text', text: 'a team member' }, { type: 'text', text: 'another ticket' }),
    )
  })

  it.each([
    ['https://jalon.example.org/projets/1', true],
    ['http://JALON.Example.ORG:8443/x', true],
    ['http://jalon.example.org.:3100/x', true],
    ['https://jalon.example.org:443/x', true],
    ['http://x@jalon.example.org/', true],
    ['http://user:secret@JALON.example.org./a', true],
    ['//jalon.example.org/projets', true],
    ['/projets/ABC/tickets/1', true],
    ['projets/ABC', true],
    ['jalon.example.org/projets', true],
    ['ailleurs.example.net/doc', true],
    ['  https://jalon.example.org/a', true],
    ['http://[::1', true],
    ['', true],
    [42, true],
    ['https://ailleurs.example.net/doc', false],
    ['https://jalon.example.org.ailleurs.example.net/', false],
    ['https://jalon@ailleurs.example.net/', false],
    ['mailto:equipe@example.org', false],
  ])('classe %s comme interne : %s', (href, internal) => {
    expect(isInternalHref(href, HOSTS)).toBe(internal)
  })

  it("retire l'adresse d'un lien vers l'instance, quel que soit le port ou le schéma, et garde les autres", () => {
    const rendered = guestTicketDocument(
      paragraph(
        linked('a', 'https://jalon.example.org/projets/1'),
        linked('b', 'http://JALON.example.org:8443/x'),
        linked('c', 'https://ailleurs.example.net/doc'),
        linked('d', 'mailto:equipe@example.org'),
      ),
      OPTIONS,
    )

    expect(rendered).toEqual(
      paragraph(
        { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'b', marks: [{ type: 'bold' }] },
        {
          type: 'text',
          text: 'c',
          marks: [
            { type: 'bold' },
            { type: 'link', attrs: { href: 'https://ailleurs.example.net/doc' } },
          ],
        },
        {
          type: 'text',
          text: 'd',
          marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'mailto:equipe@example.org' } }],
        },
      ),
    )
  })

  it("refuse ce que l'analyseur refuse : un document invalide n'est jamais servi", () => {
    expect(guestTicketDocument({ type: 'doc', content: [{ type: 'script' }] }, OPTIONS)).toBeNull()
    expect(guestTicketDocument(null, OPTIONS)).toBeNull()
    expect(guestPageDocument({ type: 'nope' }, OPTIONS)).toEqual({ type: 'doc', content: [] })
  })

  it("range le texte d'un invité en paragraphes, sans rien interpréter", () => {
    expect(guestCommentDocument('  un\r\n\r\n<b>deux</b> @x  ')).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'un' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '<b>deux</b> @x' }] },
      ],
    })
  })
})
