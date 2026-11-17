import { describe, expect, it } from 'vitest'

import { isValidBranchPattern, matchesBranchPattern } from '../../../src/gitlab/automations/glob.js'
import { issueNumbersIn } from '../../../src/gitlab/events/issue-keys.js'

describe('clés de tickets dans les textes de GitLab', () => {
  it('trouve les numéros du projet, sans tenir compte de la casse, et ignore les autres projets', () => {
    expect(issueNumbersIn(['feature/abc-12-fix-login'], 'ABC')).toEqual([12])
    expect(issueNumbersIn(['ABC-3 et abc-1, puis XYZ-9'], 'ABC')).toEqual([1, 3])
    expect(issueNumbersIn(['Corrige (ABC-7).', null, undefined, 'ABC-7 encore'], 'ABC')).toEqual([
      7,
    ])
    expect(issueNumbersIn(['XYZ-9'], 'ABC')).toEqual([])
  })

  it('exige des bornes nettes et un numéro valide', () => {
    expect(
      issueNumbersIn(['XABC-1', 'ABC-1x', 'ABC-0', 'ABC-', 'ABC1', 'sous_ABC-4_fin'], 'ABC'),
    ).toEqual([4])
    expect(issueNumbersIn(['ABC-1234567890'], 'ABC')).toEqual([])
  })
})

describe('motifs de branche', () => {
  it('valide la forme du motif', () => {
    for (const pattern of ['main', 'release/*', 'v?.x', 'a-b_c.d']) {
      expect(isValidBranchPattern(pattern), pattern).toBe(true)
    }
    for (const pattern of ['', 'a b', 'a;b', '(x)', '[a]', 'é', 'x'.repeat(101), 3]) {
      expect(isValidBranchPattern(pattern), String(pattern)).toBe(false)
    }
  })

  it('applique les jokers au nom entier, sans interpréter le reste comme une expression régulière', () => {
    expect(matchesBranchPattern('release/*', 'release/1.0')).toBe(true)
    expect(matchesBranchPattern('release/*', 'hotfix/release/1')).toBe(false)
    expect(matchesBranchPattern('main', 'main')).toBe(true)
    expect(matchesBranchPattern('main', 'mainline')).toBe(false)
    expect(matchesBranchPattern('v?.x', 'v1.x')).toBe(true)
    expect(matchesBranchPattern('v?.x', 'v12.x')).toBe(false)
    expect(matchesBranchPattern('a.b', 'axb')).toBe(false)
  })
})
