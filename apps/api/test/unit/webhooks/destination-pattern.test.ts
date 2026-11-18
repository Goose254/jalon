import { describe, expect, it } from 'vitest'

import {
  formatDestination,
  isDestinationAllowed,
  parseDestination,
} from '../../../src/webhooks/destination-pattern.js'

const canonical = (raw: string): string | null => {
  const parsed = parseDestination(raw)

  return parsed === null ? null : formatDestination(parsed)
}
const allowed = (url: string, entries: string[]): boolean =>
  isDestinationAllowed(new URL(url), entries)

describe('entrées de la liste des destinations', () => {
  it('ramène une entrée à sa forme canonique', () => {
    expect(canonical(' Hooks.Example.COM ')).toBe('hooks.example.com')
    expect(canonical('example.com:443')).toBe('example.com')
    expect(canonical('example.com:8443')).toBe('example.com:8443')
    expect(canonical('*.Example.com')).toBe('*.example.com')
    expect(canonical('10.0.0.5:8080')).toBe('10.0.0.5:8080')
    expect(canonical('[::1]:8080')).toBe('[::1]:8080')
    expect(canonical('bücher.example')).toBe('xn--bcher-kva.example')
  })

  it.each([
    '',
    '*',
    '*.com',
    '*.',
    '**.example.com',
    'a.*.example.com',
    '*.*.example.com',
    '*.10.0.0.1',
    'example.com:0',
    'example.com:65536',
    'example.com:',
    'https://example.com',
    'example.com/path',
    'user@example.com',
    'exa mple.com',
    'example.com?x=1',
  ])('refuse %j', (raw) => {
    expect(parseDestination(raw)).toBeNull()
  })

  it('un hôte exact ne couvre que lui, au port par défaut du schéma', () => {
    expect(allowed('https://hooks.example.com/x', ['hooks.example.com'])).toBe(true)
    expect(allowed('https://hooks.example.com:443/x', ['hooks.example.com'])).toBe(true)
    expect(allowed('http://hooks.example.com/x', ['hooks.example.com'])).toBe(true)
    expect(allowed('https://hooks.example.com:8443/x', ['hooks.example.com'])).toBe(false)
    expect(allowed('https://a.hooks.example.com/x', ['hooks.example.com'])).toBe(false)
    expect(allowed('https://example.com/x', ['hooks.example.com'])).toBe(false)
    expect(allowed('https://hooks.example.com.evil.test/x', ['hooks.example.com'])).toBe(false)
  })

  it('une entrée avec port ne couvre que ce port', () => {
    expect(allowed('https://hooks.example.com:8443/x', ['hooks.example.com:8443'])).toBe(true)
    expect(allowed('https://hooks.example.com/x', ['hooks.example.com:8443'])).toBe(false)
  })

  it("l'étoile couvre exactement un niveau, ni l'apex ni plus profond", () => {
    expect(allowed('https://a.example.com/x', ['*.example.com'])).toBe(true)
    expect(allowed('https://example.com/x', ['*.example.com'])).toBe(false)
    expect(allowed('https://a.b.example.com/x', ['*.example.com'])).toBe(false)
    expect(allowed('https://aexample.com/x', ['*.example.com'])).toBe(false)
    expect(allowed('https://a.example.com:8443/x', ['*.example.com'])).toBe(false)
    expect(allowed('https://a.example.com:8443/x', ['*.example.com:8443'])).toBe(true)
  })

  it('une liste vide, ou une entrée illisible, ne couvre rien', () => {
    expect(allowed('https://hooks.example.com/x', [])).toBe(false)
    expect(allowed('https://hooks.example.com/x', ['pas valide'])).toBe(false)
  })
})
