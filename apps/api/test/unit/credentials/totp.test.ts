import { Secret, TOTP } from 'otpauth'
import { describe, expect, it } from 'vitest'

import type { CredentialRepo } from '../../../src/credentials/credential.repo.js'
import type { TotpRow } from '../../../src/credentials/credential.types.js'
import { normalizeTotpCode, TotpService } from '../../../src/credentials/totp.service.js'
import { SecretBoxService } from '../../../src/crypto/secret-box.service.js'
import type { ValkeyService } from '../../../src/valkey/valkey.service.js'
import { TEST_CONFIG } from '../../support/security-doubles.js'

/** Dépôt en mémoire d'un seul compte. */
const memoryRepo = (): CredentialRepo & { row: TotpRow | null } => {
  const repo = {
    row: null as TotpRow | null,
    findTotp: () => Promise.resolve(repo.row),
    saveUnconfirmedTotp: (_user: string, secretEncrypted: string) => {
      repo.row = { secretEncrypted, confirmedAt: null, lastAcceptedStep: null }
      return Promise.resolve()
    },
    confirmTotp: (_user: string, step: number) => {
      repo.row = { ...repo.row!, confirmedAt: new Date(), lastAcceptedStep: step }
      return Promise.resolve()
    },
    acceptTotpStep: (_user: string, step: number) => {
      const last = repo.row?.lastAcceptedStep ?? null
      if (last !== null && last >= step) {
        return Promise.resolve(false)
      }
      repo.row = { ...repo.row!, lastAcceptedStep: step }
      return Promise.resolve(true)
    },
  }

  return repo as unknown as CredentialRepo & { row: TotpRow | null }
}

describe('TotpService', () => {
  const box = new SecretBoxService(TEST_CONFIG)
  const NOW = 1_700_000_000_000

  const enrolled = async (): Promise<{
    service: TotpService
    secret: string
    repo: ReturnType<typeof memoryRepo>
  }> => {
    const repo = memoryRepo()
    const service = new TotpService(repo, box, {} as ValkeyService)
    const { secret } = await service.startEnrollment('u1', 'a@example.test')

    return { service, secret, repo }
  }

  const codeAt = (secret: string, timestamp: number): string =>
    TOTP.generate({ secret: Secret.fromBase32(secret), timestamp })

  it('suit le vecteur de test de la RFC 6238 (SHA-1, 30 s, 6 chiffres)', () => {
    const secret = Secret.fromLatin1('12345678901234567890')

    expect(TOTP.generate({ secret, timestamp: 59_000 })).toBe('287082')
    expect(TOTP.generate({ secret, timestamp: 1_111_111_109_000 })).toBe('081804')
  })

  it('renvoie un secret base32 et un URI otpauth, et ne stocke que le secret chiffré', async () => {
    const { secret, repo } = await enrolled()

    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(repo.row?.secretEncrypted).not.toContain(secret)
    expect(box.open(repo.row!.secretEncrypted)).toBe(secret)
  })

  it('confirme avec un code valable et refuse un code faux ou mal formé', async () => {
    const { service, secret, repo } = await enrolled()

    expect(await service.confirmEnrollment('u1', '000000', NOW)).toBe(false)
    expect(await service.confirmEnrollment('u1', 'abcdef', NOW)).toBe(false)
    expect(await service.confirmEnrollment('u1', codeAt(secret, NOW), NOW)).toBe(true)
    expect(repo.row?.confirmedAt).not.toBeNull()
    expect(repo.row?.lastAcceptedStep).toBe(Math.floor(NOW / 30_000))
  })

  it('tolère un pas de chaque côté et pas deux', async () => {
    const { service, secret } = await enrolled()
    await service.confirmEnrollment('u1', codeAt(secret, NOW), NOW)
    const later = NOW + 10 * 30_000

    expect(await service.verifyLogin('u1', codeAt(secret, later - 30_000), later)).toBe(true)
    const again = later + 60_000
    expect(await service.verifyLogin('u1', codeAt(secret, again - 90_000), again)).toBe(false)
  })

  it("n'accepte pas deux fois le même pas ni un pas antérieur", async () => {
    const { service, secret } = await enrolled()
    await service.confirmEnrollment('u1', codeAt(secret, NOW), NOW)
    const later = NOW + 10 * 30_000
    const code = codeAt(secret, later)

    expect(await service.verifyLogin('u1', code, later)).toBe(true)
    expect(await service.verifyLogin('u1', code, later)).toBe(false)
    expect(await service.verifyLogin('u1', codeAt(secret, later - 30_000), later)).toBe(false)
    expect(await service.verifyLogin('u1', codeAt(secret, later + 30_000), later + 30_000)).toBe(
      true,
    )
  })

  it("refuse la connexion tant que l'enrôlement n'est pas confirmé", async () => {
    const { service, secret } = await enrolled()

    expect(await service.verifyLogin('u1', codeAt(secret, NOW), NOW)).toBe(false)
  })

  it('normalise un code saisi avec des espaces', () => {
    expect(normalizeTotpCode('123 456')).toBe('123456')
    expect(normalizeTotpCode('12345')).toBeNull()
    expect(normalizeTotpCode('1234567')).toBeNull()
  })
})
