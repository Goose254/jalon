// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { CredentialRepo } from './credential.repo.js'
import type { CredentialSummary } from './credential.types.js'
import { PasskeyService } from './passkey.service.js'

/** Résumé des facteurs d'un compte : ce qui est enrôlé, jamais une empreinte ni un secret. */
@Injectable()
export class CredentialSummaryService {
  constructor(
    private readonly credentials: CredentialRepo,
    private readonly passkeys: PasskeyService,
  ) {}

  async of(userId: string): Promise<CredentialSummary> {
    const [hash, totp, passkeyCount, codes] = await Promise.all([
      this.credentials.findPasswordHash(userId),
      this.credentials.findTotp(userId),
      this.passkeys.count(userId),
      this.credentials.listUnusedRecoveryCodes(userId),
    ])

    return {
      passwordSet: hash !== null,
      totpEnrolled: totp !== null && totp.confirmedAt !== null,
      passkeyCount,
      recoveryCodesLeft: codes.length,
    }
  }
}
