import { describe, expect, it } from 'vitest'

import { formatIssueKey, parseIssueKey } from '../src/issues.js'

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
