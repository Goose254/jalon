// -- Imports bibliothèques --
import { randomInt } from 'node:crypto'

import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { CredentialRepo } from './credential.repo.js'
import { hashToken, safeEqual } from '../crypto/token.js'

export const RECOVERY_CODE_COUNT = 10

/** Alphabet base32 sans chiffres ambigus : 12 caractères valent 60 bits. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const GROUPS = 3
const GROUP_LENGTH = 4

const generateCode = (): string =>
  Array.from({ length: GROUPS }, () =>
    Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),
  ).join('-')

/** Un code se compare sans tenir compte de la casse, des tirets ni des espaces. */
const normalize = (code: string): string => code.replace(/[\s-]/g, '').toUpperCase()

/** Dix codes de secours par compte, conservés sous forme d'empreintes et à usage unique. */
@Injectable()
export class RecoveryCodeService {
  constructor(private readonly credentials: CredentialRepo) {}

  /** Remplace les codes du compte par dix nouveaux et les renvoie en clair, pour une unique présentation. */
  async issue(userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, generateCode)
    await this.credentials.replaceRecoveryCodes(
      userId,
      codes.map((code) => hashToken(normalize(code))),
    )

    return codes
  }

  /** Consomme le code s'il correspond à un code non utilisé du compte ; vrai une seule fois par code. */
  async consume(userId: string, code: string): Promise<boolean> {
    const candidate = hashToken(normalize(code))
    const unused = await this.credentials.listUnusedRecoveryCodes(userId)
    // Tous les codes sont comparés, sans sortie anticipée.
    let matched: string | null = null
    for (const row of unused) {
      if (safeEqual(row.hash, candidate)) {
        matched = row.id
      }
    }

    return matched !== null && (await this.credentials.markRecoveryCodeUsed(matched))
  }
}
