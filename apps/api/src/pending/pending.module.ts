// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { PendingService } from './pending.service.js'

@Global()
@Module({
  providers: [PendingService],
  exports: [PendingService],
})
export class PendingModule {}
