// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { SealedValuesRepo } from './sealed-values.repo.js'
import { SecretsRotationService } from './secrets-rotation.service.js'
import { CryptoModule } from '../crypto/crypto.module.js'

@Module({
  imports: [CryptoModule],
  providers: [SealedValuesRepo, SecretsRotationService],
  exports: [SecretsRotationService],
})
export class SecretsModule {}
