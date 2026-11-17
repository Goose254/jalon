import { describe, expect, it } from 'vitest'

import { isValidPoints, keysOfSystemRole } from '../src/index.js'

describe("points d'histoire", () => {
  it('accepte de 0 à 999 avec une décimale au plus', () => {
    for (const value of [0, 0.5, 1, 13, 8.1, 999]) {
      expect(isValidPoints(value), String(value)).toBe(true)
    }
  })

  it("refuse un négatif, plus de 999, plus d'une décimale et ce qui n'est pas un nombre", () => {
    for (const value of [-1, -0.1, 999.1, 1000, 1.25, 0.05, Number.NaN, Infinity, '3', null]) {
      expect(isValidPoints(value), String(value)).toBe(false)
    }
  })
})

describe('gestion des versions', () => {
  it("est tenue par le responsable et l'administrateur du projet, pas par un membre", () => {
    expect(keysOfSystemRole('project-lead')).toContain('project.versions.manage')
    expect(keysOfSystemRole('project-admin')).toContain('project.versions.manage')
    expect(keysOfSystemRole('project-member')).not.toContain('project.versions.manage')
  })
})
