import { describe, expect, it } from 'vitest'

import { getInitials } from '@/components/ui/atoms/utils/initials.utils'

describe('getInitials', () => {
  it.each([
    ['Camille Laurent', 'CL'],
    ['Élodie Fontaine', 'ÉF'],
    ['jean marie dupont', 'JM'],
    ['  Prénom  ', 'P'],
    ['', ''],
  ])('%s -> %s', (name: string, expected: string): void => {
    expect(getInitials(name)).toBe(expected)
  })
})
