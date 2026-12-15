// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AdminInboundMailController } from './admin-inbound-mail.controller.js'
import { InboundMailCoreModule } from './inbound-mail-core.module.js'
import { ProjectMailController } from './project-mail.controller.js'
import { ProjectMailService } from './project-mail.service.js'

/** Le courriel entrant dans l'API : la section de l'administration et les réglages de chaque projet. */
@Module({
  imports: [InboundMailCoreModule],
  providers: [ProjectMailService],
  controllers: [AdminInboundMailController, ProjectMailController],
})
export class InboundMailModule {}
