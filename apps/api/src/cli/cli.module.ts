// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AuditModule } from '../audit/audit.module.js'
import { AuthzModule } from '../authz/authz.module.js'
import { ConfigModule } from '../config/config.module.js'
import { DatabaseModule } from '../database/database.module.js'
import { IdentityModule } from '../identity/identity.module.js'
import { ImportModule } from '../import/import.module.js'
import { MailModule } from '../mail/mail.module.js'
import { RateLimitModule } from '../rate-limit/rate-limit.module.js'
import { SessionModule } from '../session/session.module.js'
import { ValkeyModule } from '../valkey/valkey.module.js'

/**
 * Les seuls modules dont les commandes ont besoin (administration et import) : ni HTTP, ni gardes. La limitation de
 * débit n'y sert qu'à satisfaire la passerelle de co-édition, qui n'écoute rien sans serveur HTTP.
 */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ValkeyModule,
    SessionModule,
    IdentityModule,
    AuditModule,
    AuthzModule,
    MailModule,
    RateLimitModule,
    ImportModule,
  ],
})
export class CliModule {}
