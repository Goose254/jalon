// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { AuditRepo } from './audit.repo.js'
import { AuditService } from './audit.service.js'

@Global()
@Module({
  providers: [AuditRepo, AuditService],
  exports: [AuditService, AuditRepo],
})
export class AuditModule {}
