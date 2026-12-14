import { LANGUAGES } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import { MESSAGES, fill, messagesFor } from '../../../src/i18n/messages.js'
import {
  assignedMail,
  automationMail,
  commentedMail,
  digestMail,
  emailChangeConfirmMail,
  emailChangeNoticeMail,
  invitationMail,
  mentionedMail,
  pageMentionedMail,
  resetMail,
  statusChangedMail,
  testMail,
} from '../../../src/mail/mail.templates.js'
import type { MailContent, MailContext } from '../../../src/mail/mail.types.js'

/** Chaque texte du catalogue, par chemin : une liste de lignes compte pour un seul texte. */
const flatten = (node: unknown, path = ''): Map<string, string> => {
  const entries = new Map<string, string>()
  if (typeof node === 'string' || Array.isArray(node)) {
    entries.set(path, Array.isArray(node) ? node.join('\n') : node)

    return entries
  }
  for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
    for (const [childPath, text] of flatten(child, path === '' ? key : `${path}.${key}`)) {
      entries.set(childPath, text)
    }
  }

  return entries
}

const variables = (text: string): string[] =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort()

const context = (language: 'fr' | 'en'): MailContext => ({
  instanceName: 'Atelier',
  language,
  messages: MESSAGES[language],
  formatDate: (date: Date) => date.toISOString(),
  preferencesUrl: 'https://jalon.example/compte/notifications',
})

const AT = new Date('2027-01-15T07:10:00Z')

/** Un courriel de chaque sorte, dans la langue donnée. */
const everyMail = (language: 'fr' | 'en'): MailContent[] => {
  const ctx = context(language)
  const link = 'https://jalon.example/lien'

  return [
    invitationMail('a@example.test', link, AT, ctx),
    resetMail('a@example.test', link, AT, ctx),
    assignedMail('a@example.test', 'KEY-1', 'Titre', link, ctx),
    mentionedMail('a@example.test', 'KEY-1', 'Titre', link, ctx),
    commentedMail('a@example.test', 'KEY-1', 'Titre', link, ctx),
    statusChangedMail('a@example.test', 'KEY-1', 'Titre', link, ctx),
    automationMail('a@example.test', 'KEY-1', 'Titre', 'Règle', link, ctx),
    pageMentionedMail('a@example.test', 'Page', link, ctx),
    testMail('a@example.test', ctx, AT),
    emailChangeConfirmMail('a@example.test', link, AT, ctx),
    emailChangeNoticeMail('a@example.test', 'b@example.test', ctx),
    digestMail('a@example.test', [{ text: 'ligne {instance}', link }], ctx),
  ]
}

describe('catalogue des textes du serveur', () => {
  it('définit, pour chaque langue, exactement les clés et les variables du français', () => {
    const reference = flatten(MESSAGES.fr)
    for (const language of LANGUAGES) {
      const catalogue = flatten(MESSAGES[language])

      expect([...catalogue.keys()].sort(), language).toEqual([...reference.keys()].sort())
      for (const [path, text] of reference) {
        expect(variables(catalogue.get(path) ?? ''), `${language} ${path}`).toEqual(variables(text))
        expect(catalogue.get(path)?.trim(), `${language} ${path}`).not.toBe('')
      }
    }
  })

  it('remplit en une seule passe et laisse visible une variable sans valeur', () => {
    expect(fill('{a} et {b}', { a: '{b}' })).toBe('{b} et {b}')
    expect(fill('{absente}', {})).toBe('{absente}')
  })

  it('rend le français pour une langue inconnue', () => {
    expect(messagesFor('de')).toBe(MESSAGES.fr)
    expect(messagesFor('en')).toBe(MESSAGES.en)
  })

  it('écrit chaque sorte de courriel dans la langue du contexte, sans variable restée vide', () => {
    for (const mail of everyMail('en')) {
      expect(mail.text.startsWith('Hello,\n\n'), mail.subject).toBe(true)
      expect(`${mail.subject}\n${mail.text}`).not.toMatch(/Bonjour|Préférences de notification/)
    }
    for (const mail of everyMail('fr')) {
      expect(mail.text.startsWith('Bonjour,\n\n'), mail.subject).toBe(true)
    }
    // Le résumé est à part : ses lignes portent un texte déjà écrit, laissé tel quel.
    for (const mail of [...everyMail('fr').slice(0, -1), ...everyMail('en').slice(0, -1)]) {
      expect(
        mail.subject.includes('{') || /\{(link|instance|key|title|expiresAt)\}/.test(mail.text),
      ).toBe(false)
    }
  })

  it('garde le texte français des courriels tel quel', () => {
    const [invitation, reset, assigned] = everyMail('fr')

    expect(invitation?.subject).toBe('Invitation à rejoindre Atelier')
    expect(invitation?.text).toBe(
      [
        'Bonjour,',
        '',
        'Vous êtes invité(e) à créer votre compte Atelier. Ouvrez le lien ci-dessous pour choisir votre mot de passe',
        "et configurer une application d'authentification :",
        '',
        'https://jalon.example/lien',
        '',
        "Ce lien ne peut servir qu'une fois et expire le 2027-01-15T07:10:00.000Z.",
        '',
        "Si vous n'attendiez pas cette invitation, ignorez ce message.",
      ].join('\n'),
    )
    expect(
      reset?.text.endsWith(
        '\n\nPréférences de notification : https://jalon.example/compte/notifications',
      ),
    ).toBe(true)
    expect(assigned?.text).toBe(
      [
        'Bonjour,',
        '',
        'Le ticket KEY-1 vous a été attribué : Titre',
        '',
        'https://jalon.example/lien',
        '',
        'Vous pouvez désactiver ces courriels dans les préférences de notification de votre compte.',
        '',
        'Préférences de notification : https://jalon.example/compte/notifications',
      ].join('\n'),
    )
  })

  it("ne remplit pas une ligne du résumé, qui porte déjà le titre d'une personne", () => {
    const digest = everyMail('fr').at(-1)

    expect(digest?.text).toContain('- ligne {instance}')
  })
})
