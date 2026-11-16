// -- Imports bibliothèques --
import { Global, Module } from '@nestjs/common'

// -- Imports internes --
import { MailService } from './mail.service.js'
import { MAIL_TRANSPORT } from './mail.types.js'
import { SmtpTransport } from './smtp-transport.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'

@Global()
@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [APP_CONFIG],
      useFactory: (config: Env) =>
        config.SMTP_URL === undefined ? null : new SmtpTransport(config.SMTP_URL),
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
