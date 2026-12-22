/*
 * Les services que les outils appellent, et les contrôles que les gardes de l'API publique font avant eux : un outil
 * décide du droit avec l'évaluateur commun, puis appelle le même service que la route qui lui correspond.
 */

// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'

// -- Imports internes --
import { MarkdownBridge } from './markdown-bridge.js'
import { enforce, V1Access } from '../api-v1/core/access.service.js'
import { IdempotencyService } from '../api-v1/core/idempotency.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { CommentService } from '../comments/comment.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { UserService } from '../identity/user.service.js'
import { IssueBulkService } from '../issue-actions/bulk/issue-bulk.service.js'
import { IssueTemplateService } from '../issue-templates/issue-template.service.js'
import { IssueKeyService } from '../issues/issue-key.service.js'
import { IssueTransitionService } from '../issues/issue-transition.service.js'
import { IssueUpdateService } from '../issues/issue-update.service.js'
import { IssueService } from '../issues/issue.service.js'
import { LinkService } from '../links/link.service.js'
import { PageCommentService } from '../page-comments/page-comment.service.js'
import { PageExportService } from '../page-export/page-export.service.js'
import { PageContentService } from '../pages/page-content.service.js'
import { PageMoveService } from '../pages/page-move.service.js'
import { PageService } from '../pages/page.service.js'
import { VersionService } from '../planning/versions/version.service.js'
import { ProjectPeopleService } from '../projects/project-people.service.js'
import { ProjectService } from '../projects/project.service.js'
import { SearchService } from '../search/search.service.js'
import type { Principal } from '../security/principal.js'
import { SpaceService } from '../spaces/space.service.js'
import { WorkLogService } from '../time-tracking/work-log.service.js'
import { WorkflowService } from '../workflow/workflow.service.js'

@Injectable()
export class McpKit {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly authz: AuthzService,
    private readonly access: V1Access,
    readonly markdown: MarkdownBridge,
    readonly idempotency: IdempotencyService,
    readonly users: UserService,
    readonly projects: ProjectService,
    readonly people: ProjectPeopleService,
    readonly workflow: WorkflowService,
    readonly versions: VersionService,
    readonly values: CustomValuesService,
    readonly issueKeys: IssueKeyService,
    readonly issues: IssueService,
    readonly updates: IssueUpdateService,
    readonly bulk: IssueBulkService,
    readonly moves: IssueTransitionService,
    readonly comments: CommentService,
    readonly links: LinkService,
    readonly search: SearchService,
    readonly spaces: SpaceService,
    readonly pages: PageService,
    readonly contents: PageContentService,
    readonly pageMoves: PageMoveService,
    readonly pageComments: PageCommentService,
    readonly exports: PageExportService,
    readonly templates: IssueTemplateService,
    readonly time: WorkLogService,
  ) {}

  /** Origine de l'instance : base des adresses que les outils rendent. */
  get origin(): string {
    return this.config.APP_ORIGIN
  }

  /** L'identifiant du projet, une fois établi que le jeton y tient `key` (404 si caché, 403 sinon). */
  project(principal: Principal, ref: string, key: PermissionKey): Promise<string> {
    return this.access.project(principal, ref, key)
  }

  /** Le projet et le numéro du ticket désigné par sa clé, avec le même contrôle. */
  ticket(
    principal: Principal,
    ref: string,
    key: PermissionKey,
  ): Promise<{ projectId: string; number: number }> {
    return this.access.ticket(principal, ref, key)
  }

  projectIds(refs: string | string[] | undefined): Promise<string[] | undefined> {
    return this.access.projectIds(refs)
  }

  /** Établit que le jeton tient `key` sur l'espace ; un espace caché répond 404. */
  async space(principal: Principal, spaceId: string, key: PermissionKey): Promise<void> {
    enforce(await this.authz.checkSpace(principal, key, { spaceId }))
  }

  /** Établit que le jeton tient `key` sur la page, restrictions comprises ; une page cachée répond 404. */
  async page(principal: Principal, pageId: string, key: PermissionKey): Promise<void> {
    enforce(await this.authz.checkPage(principal, key, { pageId }))
  }
}
