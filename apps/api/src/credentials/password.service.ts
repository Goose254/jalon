// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { hash, verify } from '@node-rs/argon2'

// -- Imports internes --
import { isCommonPassword } from './common-passwords.js'
import type { PasswordProblem } from './credential.types.js'

export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_LENGTH = 200

/** Coût explicite (argon2id, algorithme par défaut de la bibliothèque) : une mise à jour ne doit pas le changer en silence. */
const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 }

/** Politique des mots de passe et empreintes argon2id. */
@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | null = null

  /** Motif de refus, ou `null` : 12 à 200 caractères et absent de la liste des mots de passe courants. */
  check(password: string): PasswordProblem | null {
    const length = Array.from(password).length
    if (length < PASSWORD_MIN_LENGTH) {
      return 'too_short'
    }
    if (length > PASSWORD_MAX_LENGTH) {
      return 'too_long'
    }

    return isCommonPassword(password) ? 'common' : null
  }

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS)
  }

  /** Vrai si le mot de passe correspond ; une empreinte illisible ne correspond jamais. */
  verify(storedHash: string, password: string): Promise<boolean> {
    return safeVerify(storedHash, password)
  }

  /**
   * Vérification contre une empreinte factice, de même coût qu'une vraie : un compte inconnu ou
   * inactif met autant de temps à être refusé qu'un mauvais mot de passe. Renvoie toujours faux.
   */
  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= hash('mot-de-passe-factice-sans-valeur', ARGON2_OPTIONS)
    await safeVerify(await this.dummyHash, password)

    return false
  }
}

const safeVerify = async (storedHash: string, password: string): Promise<boolean> => {
  try {
    return await verify(storedHash, password)
  } catch {
    return false
  }
}
