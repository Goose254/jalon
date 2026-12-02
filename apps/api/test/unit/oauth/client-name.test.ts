import { describe, expect, it } from 'vitest'

import { acceptableClientName } from '../../../src/oauth/client-name.js'

describe("nom déclaré d'un client", () => {
  it.each([
    ['remplissage hangul seul', '\u3164\u3164\u3164'],
    ['remplissage hangul dans le nom', 'Claude\u3164'],
    ['demi-chasse hangul', 'Claude\uffa0'],
    ['joint de mots', 'Cla\u2060ude'],
    ['séparateur invisible', 'Cla\u2063ude'],
    ['espace sans chasse', '\ufeffClaude'],
    ['trait d union conditionnel', 'Cla\u00adude'],
    ['marque de lettre arabe', 'Claude\u061c'],
    ['caractères d étiquette', 'Claude\u{e0043}\u{e006c}'],
    ['marques combinantes isolées', 'Claude\u0336\u0336'],
    ['séparateur de ligne', 'Claude\u2028Code'],
    ['séparateur de paragraphe', 'Claude\u2029'],
    ['espace braille', '\u2800'],
    ['homoglyphe cyrillique', '\u0421laude'],
    ['homoglyphe grec', 'Cl\u03b1ude'],
    ['renversement bidirectionnel', 'Nom\u202eruoy'],
    ['isolat bidirectionnel', 'Claude\u2066x\u2069'],
    ['espace sans largeur', 'Cla\u200bude'],
    ['caractère de contrôle', 'Claude\u0007'],
    ['retour à la ligne', 'Claude\nCode'],
    ['tabulation', 'Claude\tCode'],
    ['emoji', 'Claude \u{1f916}'],
    ['balise', '<img src=x>'],
    ['vide', ''],
    ['fait d espaces', '   '],
    ['espace en tête', ' Claude'],
    ['espace en fin', 'Claude '],
    ['ponctuation seule', '...'],
    ['trop long', 'a'.repeat(101)],
  ])('refuse : %s', (_label, value) => {
    expect(acceptableClientName(value)).toBeNull()
  })

  it.each([
    ['Claude Code (jalon)', 'Claude Code (jalon)'],
    ["L'assistant de Zoé", "L'assistant de Zoé"],
    ['Équipe Ça & Là - v2.1', 'Équipe Ça & Là - v2.1'],
    ['Cursor', 'Cursor'],
    ['a'.repeat(100), 'a'.repeat(100)],
    // Une forme décomposée ou en pleine chasse est ramenée à sa forme normale, sans rien retirer.
    ['Ze\u0301phyr', 'Zéphyr'],
    ['\uff23laude', 'Claude'],
  ])('accepte %j', (value, expected) => {
    expect(acceptableClientName(value)).toBe(expected)
  })
})
