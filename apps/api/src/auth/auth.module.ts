// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AuthThrottleService } from './auth-throttle.service.js'
import { AuthController } from './auth.controller.js'
import { EnrollmentController } from './enrollment.controller.js'
import { EnrollmentService } from './enrollment.service.js'
import { InvitationController } from './invitation.controller.js'
import { LoginController } from './login.controller.js'
import { LoginService } from './login.service.js'
import { OidcAdmissionService } from './oidc-admission.service.js'
import { OidcLinkService } from './oidc-link.service.js'
import { OidcLoginService } from './oidc-login.service.js'
import { OidcReauthService } from './oidc-reauth.service.js'
import { OidcController } from './oidc.controller.js'
import { SessionOpenerService } from './session-opener.service.js'
import { OidcModule } from '../oidc/oidc.module.js'

@Module({
  imports: [OidcModule],
  controllers: [
    AuthController,
    InvitationController,
    EnrollmentController,
    LoginController,
    OidcController,
  ],
  providers: [
    AuthThrottleService,
    SessionOpenerService,
    EnrollmentService,
    LoginService,
    OidcAdmissionService,
    OidcLinkService,
    OidcReauthService,
    OidcLoginService,
  ],
  exports: [AuthThrottleService, OidcLoginService],
})
export class AuthModule {}
