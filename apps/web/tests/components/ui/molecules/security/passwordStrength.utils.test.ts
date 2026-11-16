import { describe, expect, it } from 'vitest'

import { getPasswordStrength } from '@/components/ui/molecules/security/utils/passwordStrength.utils'

describe('getPasswordStrength', () => {
  it.each([
    ['', 0],
    ['court', 1],
    ['onzecaracte', 1],
    ['printemps-bleu', 2],
    ['printemps-bleu-pale', 3],
    ['une phrase de passe tres longue', 4],
  ])('classe %j au niveau %i', (password: string, level: number): void => {
    expect(getPasswordStrength(password)).toBe(level)
  })

  it('ne se laisse pas tromper par la répétition de quelques caractères', () => {
    expect(getPasswordStrength('aaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(1)
    expect(getPasswordStrength('abababababababab')).toBe(1)
  })
})
