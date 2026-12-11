import { describe, expect, it } from 'vitest'

import {
  formatDuration,
  isValidLogMinutes,
  keysOfSystemRole,
  parseDuration,
  scopesOf,
} from '../src/index.js'

describe("lecture d'une durée", () => {
  it.each([
    ['1h30', 90],
    ['1h 30m', 90],
    ['1 h 30', 90],
    ['1H30MIN', 90],
    ['1,5h', 90],
    ['1.5h', 90],
    ['0,25 h', 15],
    ['2h', 120],
    ['90m', 90],
    ['90 min', 90],
    ['90', 90],
    ['  45  ', 45],
    ['1h05', 65],
    ['24h', 1440],
    ['0', 0],
  ])('%s vaut %i minutes', (text, minutes) => {
    expect(parseDuration(text)).toBe(minutes)
  })

  it.each([
    '',
    '2j',
    '1d',
    '1 jour',
    'h',
    'abc',
    '-30',
    '1h70',
    '1h30h',
    '1,5',
    '1.5',
    '1:30',
    '1h-5',
  ])('refuse %j', (text) => {
    expect(parseDuration(text)).toBeNull()
  })
})

describe("écriture d'une durée", () => {
  it.each([
    [0, '0 min'],
    [45, '45 min'],
    [60, '1 h'],
    [65, '1 h 05'],
    [90, '1 h 30'],
    [120, '2 h'],
    [1440, '24 h'],
    [6000, '100 h'],
  ])("%i minutes s'écrit %s", (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text)
  })

  it("relit ce qu'elle écrit", () => {
    for (const minutes of [1, 59, 60, 61, 135, 1440]) {
      expect(parseDuration(formatDuration(minutes))).toBe(minutes)
    }
  })
})

describe("durée d'une saisie", () => {
  it("va d'une minute à 24 heures, en minutes entières", () => {
    for (const value of [1, 30, 1440]) {
      expect(isValidLogMinutes(value), String(value)).toBe(true)
    }
    for (const value of [0, -1, 1441, 1.5, Number.NaN, '30', null]) {
      expect(isValidLogMinutes(value), String(value)).toBe(false)
    }
  })
})

describe('permissions du suivi du temps', () => {
  it('sont des clés de projet', () => {
    for (const key of ['issue.time.log', 'issue.time.manage', 'project.time.report'] as const) {
      expect(scopesOf(key)).toEqual(['project'])
    }
  })

  it('la saisie va au membre et au-dessus, pas au lecteur', () => {
    expect(keysOfSystemRole('project-viewer')).not.toContain('issue.time.log')
    for (const role of ['project-member', 'project-lead', 'project-admin'] as const) {
      expect(keysOfSystemRole(role)).toContain('issue.time.log')
    }
  })

  it("la gestion et le rapport vont au responsable et à l'administrateur, pas au membre", () => {
    for (const key of ['issue.time.manage', 'project.time.report'] as const) {
      expect(keysOfSystemRole('project-member')).not.toContain(key)
      expect(keysOfSystemRole('project-lead')).toContain(key)
      expect(keysOfSystemRole('project-admin')).toContain(key)
    }
  })
})
