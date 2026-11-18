// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common'

// -- Imports internes --
import { createWebhookBody, updateWebhookBody } from './webhook.schemas.js'
import { WebhookService } from './webhook.service.js'
import type { DeliveryView, WebhookView, WebhookWithSecret } from './webhook.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/**
 * Les webhooks sortants d'un projet et leurs livraisons : réservés à qui détient `project.webhooks.manage`. Le secret
 * n'est rendu qu'à la création et à la rotation.
 */
@Controller('projects/:projectId/webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhookService) {}

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Get()
  list(@Param('projectId') projectId: string): Promise<{ webhooks: WebhookView[] }> {
    return this.webhooks.list(projectId)
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<WebhookWithSecret> {
    return this.webhooks.create(principal, projectId, parseBody(createWebhookBody, body))
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Patch(':webhookId')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
    @Body() body: unknown,
  ): Promise<WebhookView> {
    return this.webhooks.update(
      principal,
      projectId,
      resourceId(webhookId),
      parseBody(updateWebhookBody, body),
    )
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Delete(':webhookId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
  ): Promise<void> {
    return this.webhooks.remove(principal, projectId, resourceId(webhookId))
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Post(':webhookId/rotate-secret')
  @HttpCode(200)
  rotateSecret(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
  ): Promise<WebhookWithSecret> {
    return this.webhooks.rotateSecret(principal, projectId, resourceId(webhookId))
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Post(':webhookId/test')
  @HttpCode(202)
  test(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
  ): Promise<{ id: string }> {
    return this.webhooks.test(principal, projectId, resourceId(webhookId))
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Get(':webhookId/deliveries')
  deliveries(
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
  ): Promise<{ deliveries: DeliveryView[] }> {
    return this.webhooks.listDeliveries(projectId, resourceId(webhookId))
  }

  @RequirePermission('project.webhooks.manage', PROJECT)
  @Post(':webhookId/deliveries/:deliveryId/replay')
  @HttpCode(200)
  replay(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('webhookId') webhookId: string,
    @Param('deliveryId') deliveryId: string,
  ): Promise<{ id: string; state: 'pending' }> {
    return this.webhooks.replay(principal, projectId, resourceId(webhookId), resourceId(deliveryId))
  }
}
