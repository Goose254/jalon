// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { imapOpener } from './imap-mailbox.js'
import { InboundGate } from './inbound-gate.service.js'
import { InboundMailSettingsService } from './inbound-mail-settings.service.js'
import { InboundMailRepo } from './inbound-mail.repo.js'
import { InboundMailService } from './inbound-mail.service.js'
import { InboundWriter } from './inbound-writer.service.js'
import { MAILBOX_OPENER } from './mailbox.js'
import { ProjectMailRepo } from './project-mail.repo.js'
import { AttachmentsModule } from '../attachments/attachments.module.js'
import { CommentsModule } from '../comments/comments.module.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { IssuesModule } from '../issues/issues.module.js'
import { outboundPolicyOf } from '../outbound/outbound-policy.js'

/**
 * La relève du courriel entrant et ses réglages, sans route : la maintenance l'importe pour la tâche `mail.inbound`,
 * y compris dans un processus de commande. La boîte s'ouvre en IMAP à travers la politique d'adresse des appels sortants.
 */
@Module({
  imports: [IssuesModule, CommentsModule, AttachmentsModule],
  providers: [
    InboundMailRepo,
    ProjectMailRepo,
    InboundMailSettingsService,
    InboundGate,
    InboundWriter,
    InboundMailService,
    {
      provide: MAILBOX_OPENER,
      inject: [APP_CONFIG],
      useFactory: (env: Env) => imapOpener(outboundPolicyOf(env)),
    },
  ],
  exports: [InboundMailService, InboundMailSettingsService, InboundMailRepo, ProjectMailRepo],
})
export class InboundMailCoreModule {}
