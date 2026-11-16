// -- Imports bibliothèques --
import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, DiscoveryModule } from '@nestjs/core'

// -- Imports internes --
import { CsrfGuard } from './csrf.guard.js'
import { NeutralErrorFilter } from './neutral-error.filter.js'
import { NotFoundFallback } from './not-found.fallback.js'
import { PermissionGuard } from './permission.guard.js'
import { RouteAuditService } from './route-audit.service.js'
import { SessionGuard } from './session.guard.js'

/** Fermeture par défaut : audit des routes au démarrage, gardes globaux (CSRF, session, permission, dans cet ordre) et erreurs neutres. */
@Module({
  imports: [DiscoveryModule],
  providers: [
    RouteAuditService,
    NotFoundFallback,
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_FILTER, useClass: NeutralErrorFilter },
  ],
  exports: [RouteAuditService],
})
export class SecurityModule {}
