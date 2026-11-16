// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { CredentialSummaryService } from './credential-summary.service.js'
import { CredentialRepo } from './credential.repo.js'
import { PasskeyChallengeService } from './passkey-challenge.service.js'
import { PasskeyRepo } from './passkey.repo.js'
import { PasskeyService } from './passkey.service.js'
import { PasswordService } from './password.service.js'
import { RecoveryCodeService } from './recovery-code.service.js'
import { TotpService } from './totp.service.js'

@Global()
@Module({
  providers: [
    CredentialRepo,
    CredentialSummaryService,
    PasswordService,
    TotpService,
    RecoveryCodeService,
    PasskeyRepo,
    PasskeyChallengeService,
    PasskeyService,
  ],
  exports: [
    CredentialRepo,
    CredentialSummaryService,
    PasswordService,
    TotpService,
    RecoveryCodeService,
    PasskeyService,
  ],
})
export class CredentialsModule {}
