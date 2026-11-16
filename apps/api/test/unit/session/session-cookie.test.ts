import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'

import {
  clearSessionCookie,
  readSessionId,
  setSessionCookie,
} from '../../../src/session/session-cookie.js'

const config = { SESSION_COOKIE_NAME: '__Host-jalon_sid', SESSION_COOKIE_SECURE: true }
const ID = 'A'.repeat(43)

const requestWith = (cookie: string | undefined): Request =>
  ({ headers: { cookie } }) as unknown as Request

describe('readSessionId', () => {
  it('lit le cookie parmi d autres', () => {
    expect(readSessionId(requestWith(`a=1; __Host-jalon_sid=${ID}; b=2`), config)).toBe(ID)
  })

  it.each([
    ['aucun en-tête', undefined],
    ['un autre cookie', 'autre=1'],
    ['un nom voisin', `x__Host-jalon_sid=${ID}`],
    ['une valeur vide', '__Host-jalon_sid='],
    ['une valeur trop courte', '__Host-jalon_sid=abc'],
    ['des caractères hors base64url', `__Host-jalon_sid=${'!'.repeat(43)}`],
    ['un doublon', `__Host-jalon_sid=${ID}; __Host-jalon_sid=${ID}`],
  ])('renvoie null pour %s', (_label, header) => {
    expect(readSessionId(requestWith(header), config)).toBeNull()
  })
})

describe('attributs du cookie', () => {
  const expected = { httpOnly: true, sameSite: 'lax', path: '/', secure: true }

  it('pose et efface avec les mêmes attributs', () => {
    const response = { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response

    setSessionCookie(response, config, ID)
    clearSessionCookie(response, config)

    expect(response.cookie).toHaveBeenCalledWith('__Host-jalon_sid', ID, expected)
    expect(response.clearCookie).toHaveBeenCalledWith('__Host-jalon_sid', expected)
  })
})
