// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AccountModule } from './account/account.module.js'
import { ActivityModule } from './activity/activity.module.js'
import { AdminModule } from './admin/admin.module.js'
import { ApiV1Module } from './api-v1/api-v1.module.js'
import { AttachmentsModule } from './attachments/attachments.module.js'
import { AuditModule } from './audit/audit.module.js'
import { AuthModule } from './auth/auth.module.js'
import { AuthzModule } from './authz/authz.module.js'
import { AutomationModule } from './automation/automation.module.js'
import { AvatarsModule } from './avatars/avatars.module.js'
import { CalendarModule } from './calendar/calendar.module.js'
import { CollabModule } from './collab/collab.module.js'
import { CommentsModule } from './comments/comments.module.js'
import { ConfigModule } from './config/config.module.js'
import { CredentialsModule } from './credentials/credentials.module.js'
import { CryptoModule } from './crypto/crypto.module.js'
import { DatabaseModule } from './database/database.module.js'
import { DirectoryModule } from './directory/directory.module.js'
import { DomainEventsModule } from './domain-events/domain-events.module.js'
import { FieldsModule } from './fields/fields.module.js'
import { FiltersModule } from './filters/filters.module.js'
import { GitlabModule } from './gitlab/gitlab.module.js'
import { GuestsModule } from './guests/guests.module.js'
import { HealthModule } from './health/health.module.js'
import { HomeModule } from './home/home.module.js'
import { IdentityModule } from './identity/identity.module.js'
import { InboundMailModule } from './inbound-mail/inbound-mail.module.js'
import { IssueActionsModule } from './issue-actions/issue-actions.module.js'
import { IssueTemplatesModule } from './issue-templates/issue-templates.module.js'
import { IssuesModule } from './issues/issues.module.js'
import { LinksModule } from './links/links.module.js'
import { MailModule } from './mail/mail.module.js'
import { MaintenanceModule } from './maintenance/maintenance.module.js'
import { McpModule } from './mcp/mcp.module.js'
import { MonitoringModule } from './monitoring/monitoring.module.js'
import { NotificationsModule } from './notifications/notifications.module.js'
import { ConnectionsModule } from './oauth/connections.module.js'
import { OAuthCoreModule } from './oauth/oauth-core.module.js'
import { OAuthModule } from './oauth/oauth.module.js'
import { OutboxModule } from './outbox/outbox.module.js'
import { PageAttachmentsModule } from './page-attachments/page-attachments.module.js'
import { PageCommentsModule } from './page-comments/page-comments.module.js'
import { PageExportModule } from './page-export/page-export.module.js'
import { PageFavouritesModule } from './page-favourites/page-favourites.module.js'
import { PageRelationsModule } from './page-relations/page-relations.module.js'
import { PagesModule } from './pages/pages.module.js'
import { PendingModule } from './pending/pending.module.js'
import { PlanningModule } from './planning/planning.module.js'
import { ProjectRefsModule } from './projects/project-refs.module.js'
import { ProjectsModule } from './projects/projects.module.js'
import { RateLimitModule } from './rate-limit/rate-limit.module.js'
import { RecurrencesModule } from './recurrences/recurrences.module.js'
import { ReferencesModule } from './references/references.module.js'
import { ReportsModule } from './reports/reports.module.js'
import { SearchModule } from './search/search.module.js'
import { SecretsModule } from './secrets/secrets.module.js'
import { SecurityModule } from './security/security.module.js'
import { ServiceAccountsModule } from './service-accounts/service-accounts.module.js'
import { SessionModule } from './session/session.module.js'
import { SettingsModule } from './settings/settings.module.js'
import { SetupModule } from './setup/setup.module.js'
import { SpacesModule } from './spaces/spaces.module.js'
import { TimeTrackingModule } from './time-tracking/time-tracking.module.js'
import { ValkeyModule } from './valkey/valkey.module.js'
import { VersionsModule } from './versions/versions.module.js'
import { WatchersModule } from './watchers/watchers.module.js'
import { WebhooksModule } from './webhooks/webhooks.module.js'
import { WorkflowModule } from './workflow/workflow.module.js'

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ValkeyModule,
    CryptoModule,
    SettingsModule,
    DomainEventsModule,
    OutboxModule,
    SessionModule,
    PendingModule,
    RateLimitModule,
    MailModule,
    CredentialsModule,
    IdentityModule,
    AuditModule,
    AuthzModule,
    SecurityModule,
    ServiceAccountsModule,
    ConnectionsModule,
    OAuthCoreModule,
    HealthModule,
    MonitoringModule,
    AuthModule,
    AccountModule,
    AvatarsModule,
    AdminModule,
    ProjectsModule,
    ProjectRefsModule,
    SpacesModule,
    CollabModule,
    PagesModule,
    VersionsModule,
    PageCommentsModule,
    PageAttachmentsModule,
    ReferencesModule,
    PageRelationsModule,
    PageFavouritesModule,
    PageExportModule,
    WorkflowModule,
    FieldsModule,
    IssueTemplatesModule,
    AutomationModule,
    RecurrencesModule,
    InboundMailModule,
    IssuesModule,
    IssueActionsModule,
    CalendarModule,
    PlanningModule,
    CommentsModule,
    GuestsModule,
    AttachmentsModule,
    LinksModule,
    WatchersModule,
    FiltersModule,
    SearchModule,
    NotificationsModule,
    HomeModule,
    ActivityModule,
    ReportsModule,
    TimeTrackingModule,
    GitlabModule,
    ApiV1Module,
    McpModule,
    OAuthModule,
    WebhooksModule,
    DirectoryModule,
    SetupModule,
    SecretsModule,
    MaintenanceModule,
  ],
})
export class AppModule {}
