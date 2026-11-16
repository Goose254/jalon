// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { ValkeyService } from './valkey.service.js'

@Global()
@Module({
  providers: [ValkeyService],
  exports: [ValkeyService],
})
export class ValkeyModule {}
