// -- Imports bibliothèques --
import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { addDestinationBody } from './destination.schemas.js'
import { DestinationService } from './destination.service.js'
import type { DestinationView } from './webhook.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

/** Les destinations autorisées des webhooks : réservées à qui gère les intégrations de l'instance. */
@Controller('admin/integrations/webhook-destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationService) {}

  @RequirePermission('instance.integrations.manage')
  @Get()
  list(): Promise<{ destinations: DestinationView[] }> {
    return this.destinations.list()
  }

  @RequirePermission('instance.integrations.manage')
  @Post()
  add(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<DestinationView> {
    return this.destinations.add(principal, parseBody(addDestinationBody, body).host)
  }

  /** Répond le nombre de webhooks désactivés parce que leur hôte n'est plus autorisé. */
  @RequirePermission('instance.integrations.manage')
  @Delete(':destinationId')
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('destinationId') destinationId: string,
  ): Promise<{ disabledWebhooks: number }> {
    return this.destinations.remove(principal, resourceId(destinationId))
  }
}
