// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { readBinder } from './binder-cookie.js'
import { ConsentService, decisionBody } from './consent.service.js'
import type { ConsentView, Decider } from './consent.service.js'
import { personalEnabled } from './oauth-urls.js'
import { PersonalDisabledException } from './personal-disabled.exception.js'
import { originOf, parseBody } from '../auth/request-context.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/**
 * Écran de consentement : une session complète (second facteur fait, ou fournisseur d'identité), le navigateur qui a
 * ouvert la demande, et, pour la décision, la protection CSRF ordinaire de l'application. Une demande inconnue,
 * expirée, déjà décidée ou ouverte par un autre navigateur répond 404 ; quand l'administrateur n'a pas activé les
 * connexions personnelles, le 404 porte le motif `personal_disabled`, que l'écran dit en clair.
 */
@Controller('assistants/requests')
export class ConsentController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly consent: ConsentService,
  ) {}

  @Authenticated()
  @Get(':id')
  view(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Req() request: Request,
  ): Promise<ConsentView> {
    return this.consent.view(id, this.deciderOf(principal, request))
  }

  @Authenticated()
  @Post(':id/decision')
  @HttpCode(200)
  decide(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ redirect: string }> {
    const decider = this.deciderOf(principal, request)

    return this.consent.decide(id, decider, parseBody(decisionBody, body))
  }

  private deciderOf(principal: Principal, request: Request): Decider {
    if (!personalEnabled(this.config)) {
      throw new PersonalDisabledException()
    }

    return {
      userId: principal.userId,
      binder: readBinder(request, this.config),
      ip: originOf(request, this.config).ip,
    }
  }
}
