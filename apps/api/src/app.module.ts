// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AccountModule } from './account/account.module.js'
import { AdminModule } from './admin/admin.module.js'
import { AuditModule } from './audit/audit.module.js'
import { AuthModule } from './auth/auth.module.js'
import { AuthzModule } from './authz/authz.module.js'
import { ConfigModule } from './config/config.module.js'
import { CredentialsModule } from './credentials/credentials.module.js'
import { CryptoModule } from './crypto/crypto.module.js'
import { DatabaseModule } from './database/database.module.js'
import { DirectoryModule } from './directory/directory.module.js'
import { HealthModule } from './health/health.module.js'
import { IdentityModule } from './identity/identity.module.js'
import { MailModule } from './mail/mail.module.js'
import { PendingModule } from './pending/pending.module.js'
import { ProjectsModule } from './projects/projects.module.js'
import { RateLimitModule } from './rate-limit/rate-limit.module.js'
import { SecurityModule } from './security/security.module.js'
import { SessionModule } from './session/session.module.js'
import { ValkeyModule } from './valkey/valkey.module.js'

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ValkeyModule,
    CryptoModule,
    SessionModule,
    PendingModule,
    RateLimitModule,
    MailModule,
    CredentialsModule,
    IdentityModule,
    AuditModule,
    AuthzModule,
    SecurityModule,
    HealthModule,
    AuthModule,
    AccountModule,
    AdminModule,
    ProjectsModule,
    DirectoryModule,
  ],
})
export class AppModule {}
