import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { dmarcVerdict, parseAuthResults } from '../../../src/inbound-mail/auth-results.js'
import type { RawHeaderLine } from '../../../src/inbound-mail/auth-results.js'
import { parseMessage } from '../../../src/inbound-mail/parsed-message.js'

const TRUSTED = 'mx.example.net'

const ar = (value: string): RawHeaderLine => ({
  key: 'authentication-results',
  line: `Authentication-Results: ${value}`,
})

const other = (name: string, value: string): RawHeaderLine => ({
  key: name.toLowerCase(),
  line: `${name}: ${value}`,
})

const verdict = (lines: RawHeaderLine[], domain = 'example.com'): string => {
  const result = dmarcVerdict(lines, TRUSTED, domain)

  return result.ok ? 'pass' : result.reason
}

describe('lecture de Authentication-Results', () => {
  it('lit l’identifiant, la version, les méthodes, motifs et propriétés', () => {
    expect(
      parseAuthResults(
        ' mx.example.net 1; dkim/1=pass reason="bonne signature" header.d=example.com header.b=Ab/c+d=; dmarc=PASS (p=reject) header.from=Example.COM',
      ),
    ).toEqual({
      authservId: 'mx.example.net',
      results: [
        {
          method: 'dkim',
          result: 'pass',
          props: { 'header.d': 'example.com', 'header.b': 'Ab/c+d=' },
        },
        { method: 'dmarc', result: 'pass', props: { 'header.from': 'Example.COM' } },
      ],
    })
  })

  it('n’admet sans point que `reason` et `action`, lus puis ignorés', () => {
    expect(
      parseAuthResults('mx.example.net; dmarc=pass action=none reason="ok" header.from=example.com')
        ?.results,
    ).toEqual([{ method: 'dmarc', result: 'pass', props: { 'header.from': 'example.com' } }])
  })

  it('accepte `none` et un identifiant entre guillemets', () => {
    expect(parseAuthResults('"mx.example.net"; none')).toEqual({
      authservId: 'mx.example.net',
      results: [],
    })
  })

  it('ignore les commentaires imbriqués et les plis', () => {
    expect(
      parseAuthResults(
        'mx.example.net (a (b) c);\r\n\tdmarc=fail (dmarc=pass) header.from=example.com',
      )?.results,
    ).toEqual([{ method: 'dmarc', result: 'fail', props: { 'header.from': 'example.com' } }])
  })

  it.each([
    ['commentaire ouvert', 'mx.example.net; dmarc=pass (header.from=example.com'],
    ['chaîne ouverte', 'mx.example.net; dkim=pass reason="ouvert'],
    ['méthode sans résultat', 'mx.example.net; dmarc'],
    ['propriété sans point hors liste', 'mx.example.net; dmarc=pass from=example.com'],
    ['mot isolé après un résultat', 'mx.example.net; dmarc=pass seul header.from=example.com'],
    [
      'guillemet seul dans un commentaire',
      'mx.example.net; spf=pass (domain of "a) smtp.mailfrom=x',
    ],
    ['vide', ''],
  ])('refuse une valeur hors grammaire : %s', (_label, value) => {
    expect(parseAuthResults(value)).toBeNull()
  })
})

describe('décision DMARC', () => {
  it('passe avec un résultat dmarc=pass du serveur de confiance pour le domaine de From', () => {
    expect(verdict([ar(`${TRUSTED}; spf=pass; dmarc=pass header.from=example.com`)])).toBe('pass')
  })

  it('compare l’identifiant et le domaine sans tenir compte de la casse', () => {
    expect(verdict([ar('MX.Example.NET; DMARC=Pass header.from=EXAMPLE.com')], 'Example.Com')).toBe(
      'pass',
    )
  })

  it('lit un en-tête plié sur plusieurs lignes', () => {
    expect(
      verdict([
        ar(
          `${TRUSTED};\r\n dkim=pass header.d=example.com;\r\n\tdmarc=pass\r\n header.from=example.com`,
        ),
      ]),
    ).toBe('pass')
  })

  it('refuse sans en-tête du serveur de confiance', () => {
    expect(verdict([])).toBe('auth_missing')
    expect(verdict([ar('mx.other.example; dmarc=pass header.from=example.com')])).toBe(
      'auth_missing',
    )
  })

  it.each([
    ['préfixe', `${TRUSTED}.evil.example`],
    ['suffixe', `evil-${TRUSTED}`],
    ['sous-domaine', `a.${TRUSTED}`],
  ])('ne prend pas un identifiant voisin pour le serveur de confiance (%s)', (_label, id) => {
    expect(verdict([ar(`${id}; dmarc=pass header.from=example.com`)])).toBe('auth_missing')
  })

  it('refuse SPF ou DKIM seuls', () => {
    expect(
      verdict([
        ar(`${TRUSTED}; spf=pass smtp.mailfrom=example.com; dkim=pass header.d=example.com`),
      ]),
    ).toBe('dmarc_failed')
  })

  it('refuse dmarc=pass écrit dans un commentaire ou une chaîne', () => {
    expect(verdict([ar(`${TRUSTED}; dkim=pass (dmarc=pass header.from=example.com)`)])).toBe(
      'dmarc_failed',
    )
    expect(verdict([ar(`${TRUSTED}; dkim=pass reason="dmarc=pass header.from=example.com"`)])).toBe(
      'dmarc_failed',
    )
  })

  it('refuse un dmarc=pass pour un autre domaine que celui de From', () => {
    expect(verdict([ar(`${TRUSTED}; dmarc=pass header.from=example.org`)])).toBe('dmarc_failed')
    expect(verdict([ar(`${TRUSTED}; dmarc=pass`)])).toBe('dmarc_failed')
  })

  it('ignore un faux en-tête placé plus bas par l’expéditeur', () => {
    expect(
      verdict([
        ar(`${TRUSTED}; dmarc=fail header.from=example.com`),
        other('Received', 'from attacker.example.org by mx.example.net'),
        ar(`${TRUSTED}; dmarc=pass header.from=example.com`),
      ]),
    ).toBe('dmarc_failed')
  })

  it('refuse quand un en-tête collé au vrai contredit son résultat', () => {
    expect(
      verdict([
        other('Received', 'from mail.example.com by mx.example.net'),
        ar(`${TRUSTED}; dmarc=fail header.from=example.com`),
        ar(`${TRUSTED}; dmarc=pass header.from=example.com`),
      ]),
    ).toBe('dmarc_failed')
  })

  it('ne lit pas un en-tête de confiance placé sous celui d’un autre serveur', () => {
    expect(
      verdict([
        ar(`${TRUSTED}; dmarc=none header.from=example.com`),
        ar('relay.example.org; dmarc=pass header.from=example.com'),
        ar(`${TRUSTED}; dmarc=pass header.from=example.com`),
      ]),
    ).toBe('dmarc_failed')
  })

  it('refuse un bloc de confiance illisible', () => {
    expect(verdict([ar(`${TRUSTED}; dmarc=pass (header.from=example.com`)])).toBe('dmarc_failed')
  })
})

describe('formats des serveurs de courrier', () => {
  it.each([
    ['Microsoft 365, avec son identifiant', 'm365.eml', 'pass'],
    ['Gmail, sous un ARC-Authentication-Results', 'gmail.eml', 'pass'],
    ['rspamd', 'rspamd.eml', 'pass'],
    ['OpenDMARC, en-têtes séparés', 'opendmarc.eml', 'pass'],
    ['Postfix avec opendkim et OpenDMARC', 'postfix-opendkim.eml', 'pass'],
    ['Microsoft 365 sans identifiant de serveur', 'm365-no-id.eml', 'auth_missing'],
  ])('%s', async (_label, name, expected) => {
    const message = await parseMessage(
      readFileSync(new URL(`../../fixtures/inbound-mail/${name}`, import.meta.url)),
    )
    expect(verdict(message!.headerLines)).toBe(expected)
    expect(verdict(message!.headerLines, 'example.org')).toBe(
      expected === 'pass' ? 'dmarc_failed' : expected,
    )
  })

  it('un mot hors grammaire ne remplace jamais l’alignement sur From', () => {
    expect(verdict([ar(`${TRUSTED}; dmarc=pass action=none`)])).toBe('dmarc_failed')
    expect(verdict([ar(`${TRUSTED}; dmarc=pass from=example.com`)])).toBe('dmarc_failed')
    expect(verdict([ar(`${TRUSTED}; spf=pass dmarc=pass header.from=example.com`)])).toBe(
      'dmarc_failed',
    )
  })

  it.each([
    [
      'la parenthèse d’une adresse recopiée dans un commentaire SPF',
      `${TRUSTED}; spf=pass (domain of "a)b;dmarc=pass header.from=example.com (x"@evil.example designates) smtp.mailfrom=evil.example`,
    ],
    [
      'la même, avec action=none avant la partie glissée',
      `${TRUSTED}; spf=pass (domain of "a) action=none;dmarc=pass header.from=example.com (x"@evil.example designates) smtp.mailfrom=evil.example`,
    ],
    [
      'la même, avec un motif entre guillemets',
      `${TRUSTED}; spf=pass (domain of "a) reason="x";dmarc=pass header.from=example.com (x"@evil.example designates) smtp.mailfrom=evil.example`,
    ],
    [
      'la même, guillemet échappé dans l’adresse',
      `${TRUSTED}; spf=pass (domain of "a\\") action=none;dmarc=pass header.from=example.com (x"@evil.example designates) smtp.mailfrom=evil.example`,
    ],
    [
      'deux résultats dmarc dans un en-tête',
      `${TRUSTED}; dmarc=fail header.from=example.com; dmarc=pass header.from=example.com`,
    ],
    [
      'deux résultats dmarc qui passent tous deux',
      `${TRUSTED}; dmarc=pass header.from=example.com; dmarc=pass header.from=example.com`,
    ],
  ])('refuse une injection : %s', (_label, value) => {
    expect(verdict([ar(value)])).toBe('dmarc_failed')
  })
})
