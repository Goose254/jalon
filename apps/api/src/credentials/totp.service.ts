// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { Secret, TOTP } from 'otpauth'

// -- Imports internes --
import { CredentialRepo } from './credential.repo.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { hashToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const ISSUER = 'Jalon'
const PERIOD_SECONDS = 30
const DIGITS = 6
/** Un pas de tolérance de chaque côté du pas courant. */
const WINDOW = 1
/** Durée pendant laquelle un secret de remplacement attend sa confirmation. */
const REPLACEMENT_MS = 10 * 60 * 1000

const replacementKey = (bindingId: string): string =>
  `jalon:totp-replacement:${hashToken(bindingId)}`

export type TotpEnrollment = {
  /** Secret en base32, montré une seule fois à l'enrôlement. */
  secret: string
  otpauthUri: string
}

/** Forme d'un code saisi : six chiffres, espaces tolérés. */
export const normalizeTotpCode = (code: string): string | null => {
  const compact = code.replace(/\s/g, '')

  return /^\d{6}$/.test(compact) ? compact : null
}

/** Authentificateur TOTP (SHA-1, 6 chiffres, 30 secondes) ; le secret est chiffré au repos. */
@Injectable()
export class TotpService {
  constructor(
    private readonly credentials: CredentialRepo,
    private readonly box: SecretBoxService,
    private readonly valkey: ValkeyService,
  ) {}

  /** Génère un nouveau secret non confirmé pour le compte et le renvoie pour affichage. */
  async startEnrollment(userId: string, label: string): Promise<TotpEnrollment> {
    const secret = new Secret({ size: 20 })
    await this.credentials.saveUnconfirmedTotp(userId, this.box.seal(secret.base32))
    const totp = this.build(secret, label)

    return { secret: secret.base32, otpauthUri: totp.toString() }
  }

  /** Confirme l'enrôlement avec un premier code valable ; faux si aucun secret en attente ou code faux. */
  async confirmEnrollment(
    userId: string,
    code: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    const row = await this.credentials.findTotp(userId)
    if (row === null || row.confirmedAt !== null) {
      return false
    }
    const step = this.matchStep(row.secretEncrypted, code, null, now)
    if (step === null) {
      return false
    }
    await this.credentials.confirmTotp(userId, step)

    return true
  }

  /**
   * Remplacement depuis un compte connecté : le nouveau secret attend, chiffré, dans Valkey lié à la
   * session. L'authentificateur actuel reste valable jusqu'à la confirmation.
   */
  async startReplacement(bindingId: string, label: string): Promise<TotpEnrollment> {
    const secret = new Secret({ size: 20 })
    await this.valkey.client.set(
      replacementKey(bindingId),
      this.box.seal(secret.base32),
      'PX',
      REPLACEMENT_MS,
    )

    return { secret: secret.base32, otpauthUri: this.build(secret, label).toString() }
  }

  /** Confirme le remplacement avec un code du nouveau secret ; faux sans secret en attente ou si le code est faux. */
  async confirmReplacement(
    userId: string,
    bindingId: string,
    code: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    const sealed = await this.valkey.client.get(replacementKey(bindingId))
    const step = sealed === null ? null : this.matchStep(sealed, code, null, now)
    // Seule la requête qui retire le secret l'installe : un code ne sert qu'une fois.
    if (
      sealed === null ||
      step === null ||
      (await this.valkey.client.del(replacementKey(bindingId))) !== 1
    ) {
      return false
    }
    await this.credentials.replaceTotp(userId, sealed, step)

    return true
  }

  /** Vérifie un code de connexion ; un pas déjà accepté ne l'est plus (aucun rejeu). */
  async verifyLogin(userId: string, code: string, now: number = Date.now()): Promise<boolean> {
    const row = await this.credentials.findTotp(userId)
    if (row === null || row.confirmedAt === null) {
      return false
    }
    const step = this.matchStep(row.secretEncrypted, code, row.lastAcceptedStep, now)

    return step !== null && (await this.credentials.acceptTotpStep(userId, step))
  }

  private matchStep(
    sealed: string,
    code: string,
    afterStep: number | null,
    now: number,
  ): number | null {
    const token = normalizeTotpCode(code)
    if (token === null) {
      return null
    }
    const totp = this.build(Secret.fromBase32(this.box.open(sealed)), 'Jalon')
    const delta = totp.validate({ token, timestamp: now, window: WINDOW, afterCounter: afterStep })

    return delta === null ? null : TOTP.counter({ period: PERIOD_SECONDS, timestamp: now }) + delta
  }

  private build(secret: Secret, label: string): TOTP {
    return new TOTP({
      issuer: ISSUER,
      label,
      algorithm: 'SHA1',
      digits: DIGITS,
      period: PERIOD_SECONDS,
      secret,
    })
  }
}
