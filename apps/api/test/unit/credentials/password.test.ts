import { describe, expect, it } from 'vitest'

import { isCommonPassword } from '../../../src/credentials/common-passwords.js'
import { PasswordService } from '../../../src/credentials/password.service.js'

describe('PasswordService', () => {
  const passwords = new PasswordService()

  it('refuse sous 12 et au-dessus de 200 caractères, accepte les bornes', () => {
    expect(passwords.check('a'.repeat(11))).toBe('too_short')
    expect(passwords.check('é'.repeat(11))).toBe('too_short')
    expect(passwords.check('é'.repeat(12))).toBeNull()
    expect(passwords.check('x7!'.repeat(66) + 'abc')).toBe('too_long')
    expect(passwords.check('x7!'.repeat(66) + 'ab')).toBeNull()
  })

  it('refuse un mot de passe courant, sans tenir compte de la casse', () => {
    expect(passwords.check('passwordpassword')).toBe('common')
    expect(passwords.check('PasswordPassword')).toBe('common')
    expect(passwords.check('Qwertyuiop12')).toBe('common')
    expect(isCommonPassword('un phrase de passe assez rare 7!')).toBe(false)
  })

  it('produit une empreinte argon2id salée qui se vérifie', async () => {
    const first = await passwords.hash('correct horse battery')
    const second = await passwords.hash('correct horse battery')

    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    expect(second).not.toBe(first)
    expect(await passwords.verify(first, 'correct horse battery')).toBe(true)
    expect(await passwords.verify(first, 'correct horse batter')).toBe(false)
  })

  it('traite une empreinte illisible comme un échec, et la vérification factice comme faux', async () => {
    expect(await passwords.verify('pas une empreinte', 'x')).toBe(false)
    expect(await passwords.verifyDummy('correct horse battery')).toBe(false)
  })
})
