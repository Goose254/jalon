import { describe, expect, it } from 'vitest'

import { isValidBranchName, proposeBranchName, slugify } from '../src/gitlab.js'

describe('noms de branche GitLab', () => {
  it('propose la clé puis le titre, en minuscules et sans accent', () => {
    expect(proposeBranchName('ABC-12', 'Corriger la page "Connexion" !')).toBe(
      'abc-12-corriger-la-page-connexion',
    )
    expect(proposeBranchName('ABC-12', 'Réparer éàü')).toBe('abc-12-reparer-eau')
    expect(proposeBranchName('ABC-12', '???')).toBe('abc-12')
  })

  it('borne la part du titre sans finir sur un tiret', () => {
    const title = 'un titre '.repeat(20)

    expect(slugify(title).length).toBeLessThanOrEqual(50)
    expect(slugify(title).endsWith('-')).toBe(false)
    expect(isValidBranchName(proposeBranchName('ABC-12', title))).toBe(true)
  })

  it('refuse les noms que le dépôt ou la prudence écartent', () => {
    for (const name of [
      '',
      '-x',
      'a b',
      'a..b',
      'a//b',
      'a/',
      'a.',
      'a.lock',
      'a/.b',
      'a@{b',
      'é',
    ]) {
      expect(isValidBranchName(name), name).toBe(false)
    }
    expect(isValidBranchName('x'.repeat(101))).toBe(false)
    for (const name of ['abc-12-fix', 'feature/abc-12_fix', 'v1.2']) {
      expect(isValidBranchName(name), name).toBe(true)
    }
  })
})
