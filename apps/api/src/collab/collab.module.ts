// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { CollabAccessService } from './collab-access.service.js'
import { CollabConnections } from './collab-connections.js'
import { CollabRevocationService } from './collab-revocation.service.js'
import { CollabTicketController } from './collab-ticket.controller.js'
import { CollabTicketService } from './collab-ticket.service.js'
import { CollabVersionRepo } from './collab-version.repo.js'
import { CollabGateway } from './collab.gateway.js'
import { CollabRepo } from './collab.repo.js'
import { CollabServer } from './collab.server.js'
import { CollabService } from './collab.service.js'
import { PageContentWriter } from './page-content-writer.js'
import { PageVersionWriter } from './page-version-writer.js'
import { DomainEventsModule } from '../domain-events/domain-events.module.js'

/** Co-édition en temps réel des pages : WebSocket `/collab`, billets, droits, stockage et écritures du serveur. */
@Module({
  imports: [DomainEventsModule],
  providers: [
    CollabRepo,
    CollabVersionRepo,
    CollabConnections,
    CollabAccessService,
    CollabTicketService,
    CollabRevocationService,
    CollabServer,
    CollabGateway,
    CollabService,
    { provide: PageContentWriter, useExisting: CollabService },
    { provide: PageVersionWriter, useExisting: CollabService },
  ],
  controllers: [CollabTicketController],
  exports: [PageContentWriter, PageVersionWriter],
})
export class CollabModule {}
