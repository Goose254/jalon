import { describe, expect, it } from 'vitest'

import { replyAddress, targetOf } from '../../../src/inbound-mail/mail-address.js'
import {
  REPLY_TOKEN_DAYS,
  REPLY_TOKEN_LENGTH,
  generateAddressToken,
  inboundKeyFrom,
  isAddressToken,
  ownMailTag,
  signReply,
  verifyReply,
} from '../../../src/inbound-mail/reply-token.js'

const KEY = inboundKeyFrom(Buffer.alloc(32, 7).toString('base64'))
const OTHER_KEY = inboundKeyFrom(Buffer.alloc(32, 8).toString('base64'))
const USER = '01938a6e-0000-7000-8000-000000000001'
const OTHER_USER = '01938a6e-0000-7000-8000-000000000002'
const ISSUE = '01938a6e-0000-7000-8000-0000000000aa'
const NOW = new Date('2026-12-15T10:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000

describe('jetons de réponse', () => {
  it('rend le ticket pour le compte destinataire, en minuscules base32 et sous 64 caractères d’adresse', () => {
    const token = signReply(KEY, USER, ISSUE, NOW)

    expect(token).toMatch(/^[a-z2-7]+$/)
    expect(token).toHaveLength(REPLY_TOKEN_LENGTH)
    expect(
      replyAddress('abcdefghijklmn@example.net', token).split('@')[0]?.length,
    ).toBeLessThanOrEqual(64)
    expect(verifyReply(KEY, token, USER, NOW)).toEqual({ ok: true, issueId: ISSUE })
  })

  it('refuse le jeton d’un autre compte', () => {
    expect(verifyReply(KEY, signReply(KEY, USER, ISSUE, NOW), OTHER_USER, NOW)).toEqual({
      ok: false,
      reason: 'token_invalid',
    })
  })

  it('expire après la durée de validité', () => {
    const token = signReply(KEY, USER, ISSUE, NOW)
    const later = new Date(NOW.getTime() + (REPLY_TOKEN_DAYS + 1) * DAY_MS)

    expect(verifyReply(KEY, token, USER, later)).toEqual({ ok: false, reason: 'token_expired' })
    expect(verifyReply(KEY, token, USER, new Date(NOW.getTime() + 29 * DAY_MS)).ok).toBe(true)
  })

  it('refuse un jeton altéré, tronqué ou étranger à l’alphabet', () => {
    const token = signReply(KEY, USER, ISSUE, NOW)
    const flipped = `${token.slice(0, 5)}${token[5] === 'a' ? 'b' : 'a'}${token.slice(6)}`

    for (const bad of [flipped, token.slice(1), `${token}a`, token.toUpperCase(), '']) {
      expect(verifyReply(KEY, bad, USER, NOW).ok).toBe(false)
    }
  })

  it('ne vaut plus après un changement de clé', () => {
    expect(verifyReply(OTHER_KEY, signReply(KEY, USER, ISSUE, NOW), USER, NOW)).toEqual({
      ok: false,
      reason: 'token_invalid',
    })
  })

  it('tire des jetons de projet aléatoires et reconnaissables', () => {
    const first = generateAddressToken()

    expect(isAddressToken(first)).toBe(true)
    expect(first).not.toBe(generateAddressToken())
    expect(isAddressToken('ABC')).toBe(false)
  })

  it('marque le courrier de l’instance d’une valeur propre à sa clé', () => {
    expect(ownMailTag(KEY)).toMatch(/^[0-9a-f]{32}$/)
    expect(ownMailTag(KEY)).not.toBe(ownMailTag(OTHER_KEY))
  })
})

describe('cible d’un message', () => {
  const BASE = 'jalon@example.net'

  it('reconnaît une adresse de projet et une adresse de réponse, sans tenir compte de la casse', () => {
    expect(targetOf(BASE, ['Jalon+ABCdef@Example.NET'])).toEqual({
      kind: 'project',
      token: 'abcdef',
    })
    expect(targetOf(BASE, ['someone@example.com', 'jalon+r.xyz@example.net'])).toEqual({
      kind: 'reply',
      token: 'xyz',
    })
  })

  it('ignore l’adresse de base seule et les autres domaines', () => {
    expect(targetOf(BASE, ['jalon@example.net'])).toBe('none')
    expect(targetOf(BASE, ['jalon+abc@example.org'])).toBe('none')
    expect(targetOf(BASE, ['jalonx+abc@example.net'])).toBe('none')
    expect(targetOf(BASE, ['jalon+@example.net'])).toBe('none')
  })

  it('refuse un message qui vise deux cibles, accepte la même cible répétée', () => {
    expect(targetOf(BASE, ['jalon+abc@example.net', 'jalon+def@example.net'])).toBe('ambiguous')
    expect(targetOf(BASE, ['jalon+abc@example.net', 'JALON+abc@example.net'])).toEqual({
      kind: 'project',
      token: 'abc',
    })
  })
})
