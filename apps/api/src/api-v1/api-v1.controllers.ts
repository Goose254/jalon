// -- Imports internes --
import { V1PageCommentsController } from './documents/page-comments.controller.js'
import { V1PagesController } from './documents/pages.controller.js'
import { V1SpacesController } from './documents/spaces.controller.js'
import { OpenApiController } from './openapi/openapi.controller.js'
import { PlanningController } from './planning/planning.controller.js'
import { V1ProjectsController } from './projects/projects.controller.js'
import { V1SearchController } from './search/search.controller.js'
import { TicketAttachmentsController } from './tickets/ticket-attachments.controller.js'
import { TicketCommentsController } from './tickets/ticket-comments.controller.js'
import { TicketCreateController } from './tickets/ticket-create.controller.js'
import { TicketLinksController } from './tickets/ticket-links.controller.js'
import { TicketsController } from './tickets/tickets.controller.js'

/** Tous les contrôleurs de l'API publique : le module les enregistre, le générateur OpenAPI les décrit. */
export const V1_CONTROLLERS = [
  V1ProjectsController,
  TicketCreateController,
  TicketsController,
  TicketCommentsController,
  TicketAttachmentsController,
  TicketLinksController,
  PlanningController,
  V1SearchController,
  V1SpacesController,
  V1PagesController,
  V1PageCommentsController,
  OpenApiController,
]
