// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { OutboxDispatcher } from './outbox-dispatcher.service.js'
import { OutboxWriter } from './outbox-writer.repo.js'
import { OutboxRepo } from './outbox.repo.js'

/** L'outbox des changements : l'écrivain des dépôts et le répartiteur qui remet les lignes aux écouteurs. */
@Global()
@Module({
  providers: [OutboxRepo, OutboxDispatcher, OutboxWriter],
  exports: [OutboxWriter, OutboxDispatcher, OutboxRepo],
})
export class OutboxModule {}
