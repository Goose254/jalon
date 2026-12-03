import { describe, expect, it } from 'vitest'

import { formatIssueKey, neutralizeCell, parseIssueKey } from '../src/issues.js'

describe('clé de ticket', () => {
  it('lit la clé du projet et le numéro', () => {
    expect(parseIssueKey('JAL-123')).toEqual({ projectKey: 'JAL', number: 123 })
    expect(parseIssueKey('AB1-1')).toEqual({ projectKey: 'AB1', number: 1 })
  })

  it('refuse toute autre forme', () => {
    for (const value of [
      'jal-1',
      'JAL-0',
      'JAL-01',
      'JAL-',
      'JAL1',
      '1AB-3',
      'JAL-1x',
      'JAL-9999999999',
      42,
      null,
    ]) {
      expect(parseIssueKey(value), String(value)).toBeNull()
    }
  })

  it("écrit la clé que l'on sait relire", () => {
    expect(parseIssueKey(formatIssueKey('JAL', 7))).toEqual({ projectKey: 'JAL', number: 7 })
  })
})

describe('cellule de tableur', () => {
  it('préfixe les valeurs que le tableur lirait comme une formule', () => {
    for (const value of ['=1+1', '+SUM(A1)', '-2', '@cmd', '\tx', '\rx']) {
      expect(neutralizeCell(value)).toBe(`'${value}`)
    }
  })

  it('laisse les autres valeurs telles quelles', () => {
    for (const value of ['', 'ABC-1', 'a=b', 'Écrire le plan']) {
      expect(neutralizeCell(value)).toBe(value)
    }
  })
})
