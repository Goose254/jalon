import { describe, expect, it } from 'vitest'

import {
  canonicalRedirectUri,
  isLoopbackRedirect,
  isRedirectAllowed,
  matchRedirectUri,
  redirectHostOf,
} from '../../../src/oauth/redirect-uri.js'

describe("adresses de retour d'un client", () => {
  it.each([
    ['https://assistant.example.com/cb', true],
    ['http://127.0.0.1:3000/cb', true],
    ['http://[::1]:3000/cb', true],
    ['http://localhost:3000/cb', true],
    ['http://127.0.0.1/cb', true],
    ['http://127.0.0.1:0/cb', false],
    ['https://assistant.example.com:0/cb', false],
    ['http://assistant.example.com/cb', false],
    ['http://127.0.0.1.example.com/cb', false],
    ['https://assistant.example.com/cb#', false],
    ['https://u:p@assistant.example.com/cb', false],
    ['vscode://callback', false],
    ['data:text/html,x', false],
    ['/relative', false],
    ['', false],
  ])('%s acceptable : %s', (uri, expected) => {
    expect(canonicalRedirectUri(uri) !== null).toBe(expected)
  })

  it('garde la forme canonique : hôte en minuscules, sans port par défaut, chemin inchangé', () => {
    expect(canonicalRedirectUri('https://Assistant.EXAMPLE.com:443/Cb?x=1')).toBe(
      'https://assistant.example.com/Cb?x=1',
    )
    expect(canonicalRedirectUri('http://LOCALHOST:80/cb')).toBe('http://localhost/cb')
    expect(canonicalRedirectUri(' https://a.example.com/cb ')).toBe('https://a.example.com/cb')
    expect(canonicalRedirectUri('https://a.exa\nmple.com/cb')).toBe('https://a.example.com/cb')
  })

  it('permet la boucle locale toujours, et https sur un hôte listé seulement', () => {
    const policy = { hosts: ['assistant.example.com'] }

    expect(isRedirectAllowed('http://127.0.0.1:4567/cb', { hosts: [] })).toBe(true)
    expect(isRedirectAllowed('http://[::1]:4567/cb', { hosts: [] })).toBe(true)
    expect(isRedirectAllowed('http://localhost:4567/cb', { hosts: [] })).toBe(true)
    expect(isRedirectAllowed('http://127.0.0.1:0/cb', policy)).toBe(false)
    expect(isRedirectAllowed('https://assistant.example.com/cb', { hosts: [] })).toBe(false)
    expect(isRedirectAllowed('https://assistant.example.com/cb', policy)).toBe(true)
    expect(isRedirectAllowed('https://evil.assistant.example.com/cb', policy)).toBe(false)
    expect(isRedirectAllowed('https://assistant.example.com.evil.example/cb', policy)).toBe(false)
    expect(isRedirectAllowed('http://assistant.example.com/cb', policy)).toBe(false)
  })

  it("compare exactement, sauf le port d'une adresse de boucle locale", () => {
    const registered = [
      'http://127.0.0.1:3000/cb',
      'http://localhost:4000/cb',
      'https://a.example.com/cb',
    ]

    expect(matchRedirectUri('http://127.0.0.1:3000/cb', registered)).toBe(
      'http://127.0.0.1:3000/cb',
    )
    expect(matchRedirectUri('http://127.0.0.1:5555/cb', registered)).toBe(
      'http://127.0.0.1:5555/cb',
    )
    expect(matchRedirectUri('http://localhost:6000/cb', registered)).toBe(
      'http://localhost:6000/cb',
    )
    expect(matchRedirectUri('http://127.0.0.1:5555/autre', registered)).toBeNull()
    expect(matchRedirectUri('http://localhost:3000/cb', registered.slice(0, 1))).toBeNull()
    expect(matchRedirectUri('https://a.example.com:444/cb', registered)).toBeNull()
    expect(matchRedirectUri('https://a.example.com/cb?x=1', registered)).toBeNull()
    expect(matchRedirectUri('http://127.0.0.1:5555/cb#x', registered)).toBeNull()
    expect(matchRedirectUri('http://127.0.0.1:0/cb', registered)).toBeNull()
    expect(matchRedirectUri('https://A.example.com/cb', registered)).toBeNull()
  })

  it("montre l'hôte et dit si l'adresse reste sur la machine", () => {
    expect(redirectHostOf('http://127.0.0.1:3000/cb')).toBe('127.0.0.1:3000')
    expect(isLoopbackRedirect('http://localhost:3000/cb')).toBe(true)
    expect(isLoopbackRedirect('https://a.example.com/cb')).toBe(false)
  })
})
