// -- Imports bibliothèques --
import { Buffer } from 'node:buffer'

import { Controller, HttpCode, Inject, Param, Post, Req } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import type { HookRequest } from './hook-body.js'
import { HookReceiverService } from './hook-receiver.service.js'
import { originOf } from '../../auth/request-context.js'
import { APP_CONFIG } from '../../config/config.module.js'
import type { Env } from '../../config/env.js'
import { Public } from '../../security/route-markers.js'

const header = (request: Request, name: string): string | undefined => {
  const value = request.headers[name]

  return typeof value === 'string' ? value : undefined
}

/**
 * Le récepteur des webhooks GitLab, hors du préfixe `/api` : le proxy de production route `/hooks` vers l'API. Il
 * répond 202 sans corps dès que l'événement est rangé.
 */
@Controller('hooks/gitlab')
export class HookReceiverController {
  constructor(
    private readonly receiver: HookReceiverService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  @Public('EXP-07')
  @Post(':linkId')
  @HttpCode(202)
  async receive(@Param('linkId') linkId: string, @Req() request: Request): Promise<void> {
    await this.receiver.receive({
      linkId,
      secret: header(request, 'x-gitlab-token'),
      deliveryHeaders: {
        idempotencyKey: header(request, 'idempotency-key'),
        webhookId: header(request, 'webhook-id'),
        eventUuid: header(request, 'x-gitlab-event-uuid'),
      },
      body: (request as HookRequest).hookBody ?? Buffer.alloc(0),
      address: originOf(request, this.config).ip,
    })
  }
}
