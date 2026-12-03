// -- Imports bibliothèques --
import { Module } from '@nestjs/common'
import { DiscoveryModule } from '@nestjs/core'

// -- Imports internes --
import { V1_CONTROLLERS } from './api-v1.controllers.js'
import { V1Access } from './core/access.service.js'
import { IdempotencyRepo } from './core/idempotency.repo.js'
import { IdempotencyService } from './core/idempotency.service.js'
import { V1ResponseInterceptor } from './core/response.interceptor.js'
import { AttachmentsModule } from '../attachments/attachments.module.js'
import { CollabModule } from '../collab/collab.module.js'
import { CommentsModule } from '../comments/comments.module.js'
import { FieldsModule } from '../fields/fields.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { LinksModule } from '../links/links.module.js'
import { PageCommentsModule } from '../page-comments/page-comments.module.js'
import { PageExportModule } from '../page-export/page-export.module.js'
import { PagesModule } from '../pages/pages.module.js'
import { PlanningModule } from '../planning/planning.module.js'
import { ProjectsModule } from '../projects/projects.module.js'
import { SearchModule } from '../search/search.module.js'
import { SpacesModule } from '../spaces/spaces.module.js'

/** L'API publique `/api/v1` : des contrôleurs minces au-dessus des services que les écrans appellent aussi. */
@Module({
  imports: [
    DiscoveryModule,
    ProjectsModule,
    IssuesModule,
    LinksModule,
    CommentsModule,
    AttachmentsModule,
    PlanningModule,
    SearchModule,
    SpacesModule,
    PagesModule,
    PageCommentsModule,
    PageExportModule,
    CollabModule,
    FieldsModule,
  ],
  providers: [V1Access, IdempotencyRepo, IdempotencyService, V1ResponseInterceptor],
  controllers: V1_CONTROLLERS,
  // Le serveur MCP réutilise la résolution des références et les clés d'idempotence de l'API publique.
  exports: [V1Access, IdempotencyService],
})
export class ApiV1Module {}
