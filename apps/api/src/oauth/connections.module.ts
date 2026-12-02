// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { ConnectionRepo } from './connection.repo.js'
import { ConnectionService } from './connection.service.js'

/**
 * Les connexions d'assistants et leur révocation, que l'identité (désactivation, réinitialisation) et l'administration
 * appellent ; le dépôt et le journal d'audit suffisent, la ligne de commande le charge aussi.
 */
@Global()
@Module({
  providers: [ConnectionRepo, ConnectionService],
  exports: [ConnectionRepo, ConnectionService],
})
export class ConnectionsModule {}
