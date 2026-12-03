// -- Imports bibliothèques --
import { Inject, Injectable } from '@nestjs/common'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'

// -- Imports internes --
import { PasskeyChallengeService } from './passkey-challenge.service.js'
import { PasskeyRepo } from './passkey.repo.js'
import { DEFAULT_PASSKEY_NAME } from './passkey.schemas.js'
import type {
  ChallengeScope,
  PasskeyRegistration,
  PasskeyRemoval,
  PasskeyRow,
  PasskeyView,
} from './passkey.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

const RP_NAME = 'Jalon'

/** ES256, EdDSA, RS256 : les mêmes algorithmes à l'inscription qu'à la vérification. */
const ALGORITHMS = [-7, -8, -257]

type Account = { id: string; email: string; displayName: string }

export const toView = (row: PasskeyRow): PasskeyView => ({
  id: row.id,
  name: row.name,
  transports: row.transports,
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
})

/**
 * Clés d'accès WebAuthn, second facteur de remplacement. Chaque contrôle est explicite et refuse par
 * défaut : défi à usage unique (retiré avant toute vérification), origine égale à `APP_ORIGIN`,
 * identifiant de partie de confiance égal à l'hôte de cette origine, vérification de l'utilisateur
 * exigée, clé appartenant au compte de l'état en attente (jamais déduit d'une donnée du client) et
 * compteur de signature qui ne recule pas.
 */
@Injectable()
export class PasskeyService {
  private readonly rpId: string

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly repo: PasskeyRepo,
    private readonly challenges: PasskeyChallengeService,
  ) {
    this.rpId = new URL(config.APP_ORIGIN).hostname
  }

  list(userId: string): Promise<PasskeyView[]> {
    return this.repo.listByUser(userId).then((rows) => rows.map(toView))
  }

  count(userId: string): Promise<number> {
    return this.repo.countByUser(userId)
  }

  rename(userId: string, id: string, name: string): Promise<boolean> {
    return this.repo.rename(userId, id, name)
  }

  remove(userId: string, id: string): Promise<PasskeyRemoval> {
    return this.repo.remove(userId, id)
  }

  /** Options d'inscription ; le défi est retenu, lié à `bindingId` (état en attente ou session). */
  async beginRegistration(
    scope: ChallengeScope,
    bindingId: string,
    user: Account,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const existing = await this.repo.listByUser(user.id)
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: this.rpId,
      userName: user.email,
      userDisplayName: user.displayName,
      userID: new TextEncoder().encode(user.id),
      attestationType: 'none',
      excludeCredentials: existing.map((row) => ({
        id: row.credentialId,
        transports: row.transports,
      })),
      authenticatorSelection: { residentKey: 'discouraged', userVerification: 'required' },
      supportedAlgorithmIDs: ALGORITHMS,
    })
    await this.challenges.put(scope, bindingId, options.challenge)

    return options
  }

  /** Vérifie l'inscription et enregistre la clé sur le compte `userId`. */
  async finishRegistration(
    scope: ChallengeScope,
    bindingId: string,
    userId: string,
    response: RegistrationResponseJSON,
    name: string | undefined,
  ): Promise<PasskeyRegistration> {
    // Retiré avant la vérification : le défi ne sert qu'une fois, que la réponse soit bonne ou non.
    const challenge = await this.challenges.take(scope, bindingId)
    if (challenge === null) {
      return { ok: false, reason: 'challenge' }
    }
    let verified
    try {
      verified = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: this.config.APP_ORIGIN,
        expectedRPID: this.rpId,
        requireUserPresence: true,
        requireUserVerification: true,
        supportedAlgorithmIDs: ALGORITHMS,
      })
    } catch {
      return { ok: false, reason: 'verification' }
    }
    if (!verified.verified || !verified.registrationInfo.userVerified) {
      return { ok: false, reason: 'verification' }
    }

    const { credential } = verified.registrationInfo
    if ((await this.repo.findByCredentialId(credential.id)) !== null) {
      return { ok: false, reason: 'duplicate' }
    }
    const created = await this.repo.create({
      userId,
      credentialId: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: credential.transports ?? response.response.transports ?? [],
      name: name ?? DEFAULT_PASSKEY_NAME,
    })

    return created === null
      ? { ok: false, reason: 'duplicate' }
      : { ok: true, passkey: toView(created) }
  }

  /** Options de connexion limitées aux clés du compte, ou `null` quand il n'en a aucune. */
  async beginAuthentication(
    bindingId: string,
    userId: string,
  ): Promise<PublicKeyCredentialRequestOptionsJSON | null> {
    const existing = await this.repo.listByUser(userId)
    if (existing.length === 0) {
      return null
    }
    const options = await generateAuthenticationOptions({
      rpID: this.rpId,
      userVerification: 'required',
      allowCredentials: existing.map((row) => ({
        id: row.credentialId,
        transports: row.transports,
      })),
    })
    await this.challenges.put('login', bindingId, options.challenge)

    return options
  }

  /** Vrai quand la réponse prouve la possession d'une clé du compte `userId`, avec un compteur qui progresse. */
  async finishAuthentication(
    bindingId: string,
    userId: string,
    response: AuthenticationResponseJSON,
  ): Promise<boolean> {
    const challenge = await this.challenges.take('login', bindingId)
    if (challenge === null) {
      return false
    }
    const stored = await this.repo.findByCredentialId(response.id)
    if (stored === null || stored.userId !== userId) {
      return false
    }
    let verified
    try {
      verified = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: this.config.APP_ORIGIN,
        expectedRPID: this.rpId,
        requireUserVerification: true,
        credential: {
          id: stored.credentialId,
          publicKey: new Uint8Array(stored.publicKey),
          counter: stored.counter,
          transports: stored.transports,
        },
      })
    } catch {
      return false
    }
    if (!verified.verified || !verified.authenticationInfo.userVerified) {
      return false
    }

    return this.repo.advanceCounter(stored.id, verified.authenticationInfo.newCounter)
  }
}
