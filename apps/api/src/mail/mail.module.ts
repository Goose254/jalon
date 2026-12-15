// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { MailConfigService } from './mail-config.service.js'
import { MailService } from './mail.service.js'
import { MAIL_TRANSPORT } from './mail.types.js'
import { SmtpTransport } from './smtp-transport.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { InboundKeyService } from '../inbound-mail/inbound-key.service.js'
import { outboundPolicyOf } from '../outbound/outbound-policy.js'

@Global()
@Module({
  providers: [
    MailConfigService,
    {
      provide: MAIL_TRANSPORT,
      inject: [MailConfigService, APP_CONFIG],
      useFactory: (config: MailConfigService, env: Env) =>
        new SmtpTransport(config, outboundPolicyOf(env)),
    },
    MailService,
    InboundKeyService,
  ],
  exports: [MailService, MailConfigService, InboundKeyService],
})
export class MailModule {}
