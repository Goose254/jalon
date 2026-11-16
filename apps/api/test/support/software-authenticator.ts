import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import type { KeyObject } from 'node:crypto'

import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'

import { TEST_APP_ORIGIN } from './test-env.js'

const FLAG_UP = 0x01
const FLAG_UV = 0x04
const FLAG_AT = 0x40

const encode = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url')

// -- CBOR minimal : entiers, octets, textes et tables, ce qu'exigent une clé COSE et un objet d'attestation --
type Cbor = number | string | Uint8Array | Map<Cbor, Cbor>

const head = (major: number, length: number): Buffer => {
  if (length < 24) {
    return Buffer.from([(major << 5) | length])
  }
  if (length < 256) {
    return Buffer.from([(major << 5) | 24, length])
  }

  return Buffer.from([(major << 5) | 25, length >> 8, length & 0xff])
}

const cbor = (value: Cbor): Buffer => {
  if (typeof value === 'number') {
    return value >= 0 ? head(0, value) : head(1, -1 - value)
  }
  if (typeof value === 'string') {
    const text = Buffer.from(value, 'utf8')

    return Buffer.concat([head(3, text.length), text])
  }
  if (value instanceof Map) {
    return Buffer.concat([
      head(5, value.size),
      ...[...value].flatMap(([key, entry]) => [cbor(key), cbor(entry)]),
    ])
  }

  return Buffer.concat([head(2, value.length), value])
}

/** Options communes aux réponses ; chaque champ sert à fabriquer un refus précis. */
export type Tampering = {
  /** Défi signé dans la réponse, à la place de celui des options. */
  challenge?: string
  /** Origine déclarée par le navigateur. */
  origin?: string
  /** Vérification de l'utilisateur : vrai par défaut. */
  userVerified?: boolean
}

export type AssertionTampering = Tampering & {
  /** Compteur de signature imposé, à la place du suivant. */
  counter?: number
}

/**
 * Authentificateur logiciel pour les tests : une paire de clés ES256, une attestation "none" et des
 * assertions dont le compteur et le drapeau de vérification de l'utilisateur se pilotent.
 */
export class SoftwareAuthenticator {
  readonly credentialId: string
  counter = 0
  private readonly privateKey: KeyObject
  private readonly cosePublicKey: Buffer
  private readonly rpIdHash: Buffer

  constructor(
    private readonly rpId = new URL(TEST_APP_ORIGIN).hostname,
    credentialId: Buffer = randomBytes(32),
  ) {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    this.privateKey = privateKey
    this.credentialId = encode(credentialId)
    const jwk = publicKey.export({ format: 'jwk' })
    this.cosePublicKey = cbor(
      new Map<Cbor, Cbor>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x ?? '', 'base64url')],
        [-3, Buffer.from(jwk.y ?? '', 'base64url')],
      ]),
    )
    this.rpIdHash = createHash('sha256').update(this.rpId).digest()
  }

  private flags(userVerified: boolean, attested: boolean): number {
    return FLAG_UP | (userVerified ? FLAG_UV : 0) | (attested ? FLAG_AT : 0)
  }

  private counterBytes(): Buffer {
    const bytes = Buffer.alloc(4)
    bytes.writeUInt32BE(this.counter)

    return bytes
  }

  private clientData(type: string, challenge: string, origin: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }))
  }

  /** Réponse à `navigator.credentials.create` pour les options reçues du serveur. */
  register(options: { challenge: string }, tampering: Tampering = {}): RegistrationResponseJSON {
    const id = Buffer.from(this.credentialId, 'base64url')
    const idLength = Buffer.alloc(2)
    idLength.writeUInt16BE(id.length)
    const authData = Buffer.concat([
      this.rpIdHash,
      Buffer.from([this.flags(tampering.userVerified ?? true, true)]),
      this.counterBytes(),
      Buffer.alloc(16),
      idLength,
      id,
      this.cosePublicKey,
    ])
    const attestation = cbor(
      new Map<Cbor, Cbor>([
        ['fmt', 'none'],
        ['attStmt', new Map<Cbor, Cbor>()],
        ['authData', authData],
      ]),
    )

    return {
      id: this.credentialId,
      rawId: this.credentialId,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: encode(
          this.clientData(
            'webauthn.create',
            tampering.challenge ?? options.challenge,
            tampering.origin ?? TEST_APP_ORIGIN,
          ),
        ),
        attestationObject: encode(attestation),
        transports: ['internal'],
      },
    }
  }

  /** Réponse à `navigator.credentials.get` ; le compteur avance d'un cran sauf indication contraire. */
  assert(
    options: { challenge: string },
    tampering: AssertionTampering = {},
  ): AuthenticationResponseJSON {
    this.counter = tampering.counter ?? this.counter + 1
    const authData = Buffer.concat([
      this.rpIdHash,
      Buffer.from([this.flags(tampering.userVerified ?? true, false)]),
      this.counterBytes(),
    ])
    const clientDataJSON = this.clientData(
      'webauthn.get',
      tampering.challenge ?? options.challenge,
      tampering.origin ?? TEST_APP_ORIGIN,
    )
    const signature = sign(
      'sha256',
      Buffer.concat([authData, createHash('sha256').update(clientDataJSON).digest()]),
      { key: this.privateKey, dsaEncoding: 'der' },
    )

    return {
      id: this.credentialId,
      rawId: this.credentialId,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: encode(clientDataJSON),
        authenticatorData: encode(authData),
        signature: encode(signature),
      },
    }
  }
}
