// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MarkdownBridgeModule } from './markdown-bridge.module.js'
import { McpKit } from './mcp-kit.js'
import { McpRequestHandler } from './mcp-request.handler.js'
import { McpServerFactory } from './mcp-server.factory.js'
import { McpHttpController } from './mcp.controller.js'
import { ApiV1Module } from '../api-v1/api-v1.module.js'
import { CommentsModule } from '../comments/comments.module.js'
import { FieldsModule } from '../fields/fields.module.js'
import { IssueActionsModule } from '../issue-actions/issue-actions.module.js'
import { IssueTemplatesModule } from '../issue-templates/issue-templates.module.js'
import { IssuesModule } from '../issues/issues.module.js'
import { LinksModule } from '../links/links.module.js'
import { PageCommentsModule } from '../page-comments/page-comments.module.js'
import { PageExportModule } from '../page-export/page-export.module.js'
import { PagesModule } from '../pages/pages.module.js'
import { PlanningModule } from '../planning/planning.module.js'
import { ProjectsModule } from '../projects/projects.module.js'
import { SearchModule } from '../search/search.module.js'
import { SpacesModule } from '../spaces/spaces.module.js'
import { TimeTrackingModule } from '../time-tracking/time-tracking.module.js'
import { WorkflowModule } from '../workflow/workflow.module.js'

/** Le serveur MCP : une porte de plus sur les services que l'API publique appelle, sous l'identité du jeton. */
@Module({
  imports: [
    ApiV1Module,
    ProjectsModule,
    IssuesModule,
    IssueActionsModule,
    LinksModule,
    CommentsModule,
    WorkflowModule,
    PlanningModule,
    FieldsModule,
    SearchModule,
    SpacesModule,
    PagesModule,
    PageCommentsModule,
    PageExportModule,
    MarkdownBridgeModule,
    IssueTemplatesModule,
    TimeTrackingModule,
  ],
  providers: [McpKit, McpServerFactory, McpRequestHandler],
  controllers: [McpHttpController],
})
export class McpModule {}
