import { describe, expect, it } from 'vitest'

import { stripReply } from '../../../src/inbound-mail/reply-strip.js'

describe('retrait des citations d’une réponse', () => {
  it.each([
    [
      'Gmail (anglais)',
      'Thanks, fixed.\n\nOn Mon, Dec 14, 2026 at 10:00 AM Jalon <jalon@example.net> wrote:\n> A comment was added\n> to PRJ-1',
      'Thanks, fixed.',
    ],
    [
      'Gmail (français, ligne coupée)',
      'C’est corrigé.\n\nLe lun. 14 déc. 2026 à 10:00, Jalon <jalon@example.net>\na écrit :\n\n> Un commentaire a été ajouté',
      'C’est corrigé.',
    ],
    [
      'Apple Mail',
      'Vu.\n\n> On 14 Dec 2026, at 10:00, Jalon <jalon@example.net> wrote:\n> \n> Status changed',
      'Vu.',
    ],
    [
      'Thunderbird (français)',
      'Je regarde.\n\nLe 14/12/2026 à 10:00, Jalon a écrit :\n> Statut modifié',
      'Je regarde.',
    ],
    [
      'Thunderbird (anglais) avec signature',
      'Looking.\n\n-- \nCamille Test\nSupport\n\nOn 12/14/26 10:00, Jalon wrote:\n> Status changed',
      'Looking.',
    ],
    [
      'Outlook (anglais)',
      'Done.\n\n________________________________\nFrom: Jalon <jalon@example.net>\nSent: Monday, December 14, 2026 10:00\nTo: Camille\nSubject: PRJ-1\n\nA comment was added',
      'Done.',
    ],
    [
      'Outlook (français)',
      'Fait.\n\nDe : Jalon <jalon@example.net>\nEnvoyé : lundi 14 décembre 2026 10:00\nÀ : Camille\nObjet : PRJ-1\n\nUn commentaire',
      'Fait.',
    ],
    ['Outlook (message d’origine)', "Fait.\n-----Message d'origine-----\nDe : Jalon", 'Fait.'],
  ])('%s', (_label, text, expected) => {
    expect(stripReply(text)).toBe(expected)
  })

  it('garde les réponses intercalées et retire les lignes citées', () => {
    expect(
      stripReply(
        'On Mon, Jalon wrote:\n> Première question ?\nRéponse un.\n> Deuxième question ?\nRéponse deux.',
      ),
    ).toBe('Réponse un.\nRéponse deux.')
  })

  it('garde un texte sans citation, y compris une ligne « On ... wrote: » sans citation qui suit', () => {
    expect(stripReply('Le point bloquant :\nOn verra demain ce qu’il a écrit :\nla suite.')).toBe(
      'Le point bloquant :\nOn verra demain ce qu’il a écrit :\nla suite.',
    )
  })

  it('rend une chaîne vide quand tout est cité', () => {
    expect(stripReply('> seulement\n> des citations')).toBe('')
  })
})
