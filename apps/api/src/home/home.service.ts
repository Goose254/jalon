// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { HomeBlocksRepo, HOME_PAGES_MAX } from './home-blocks.repo.js'
import { HomeVisitRepo } from './home-visit.repo.js'
import type { HomeRecent, HomeView, RecentTarget } from './home.types.js'
import { RecentViewRepo } from './recent-view.repo.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { NotificationService } from '../notifications/notification.service.js'
import { PageNotificationService } from '../notifications/page-notification.service.js'
import { PageFavouriteRepo } from '../page-favourites/page-favourite.repo.js'
import { dayResolver, validTimeZone } from '../reports/engine/days.js'
import { SettingsService } from '../settings/settings.service.js'

/** Consultations récentes servies sur l'accueil et dans la palette. */
export const HOME_RECENTS = 12
export const PALETTE_RECENTS = 20

/** Fenêtre de « ce qui a changé » à la première visite, en jours. */
const FIRST_VISIT_DAYS = 7

/** Notifications non lues citées sur l'accueil. */
const HOME_NOTIFICATIONS = 5

/**
 * L'accueil d'une personne : chaque bloc est lu pour elle, limité aux projets et aux espaces qu'elle lit au moment de la
 * requête, en un nombre de requêtes qui ne dépend ni du nombre de projets ni de celui de tickets.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly blocks: HomeBlocksRepo,
    private readonly visits: HomeVisitRepo,
    private readonly recents: RecentViewRepo,
    private readonly favourites: PageFavouriteRepo,
    private readonly notifications: NotificationService,
    private readonly pageNotifications: PageNotificationService,
    private readonly authz: AuthzService,
    private readonly settings: SettingsService,
  ) {}

  async read(caller: AuthzCaller): Promise<HomeView> {
    const timeZone = validTimeZone(
      (await this.settings.value('instance.timezone')) ?? 'Europe/Paris',
    )
    const now = new Date()
    const today = dayResolver(timeZone)(now)
    const [projectIds, scope, previous] = await Promise.all([
      this.authz.readableProjectIds(caller),
      this.authz.readableSpaceScope(caller),
      this.visits.touch(caller.userId),
    ])
    const since = previous ?? new Date(now.getTime() - FIRST_VISIT_DAYS * 86_400_000)
    const [
      assigned,
      watched,
      sprints,
      edited,
      starred,
      recents,
      unread,
      pageMentions,
      unreadTotal,
    ] = await Promise.all([
      this.blocks.assigned(caller.userId, projectIds, today),
      this.blocks.watched(caller.userId, projectIds, since),
      this.blocks.activeSprints(projectIds),
      this.blocks.editedPages(caller.userId, scope),
      this.favourites.list(caller.userId, scope),
      this.recents.list(caller.userId, projectIds, scope, HOME_RECENTS),
      this.notifications.list(caller.userId, {
        unread: true,
        cursor: undefined,
        limit: HOME_NOTIFICATIONS,
      }),
      this.pageNotifications.list(caller.userId, { unread: true, cursor: undefined, limit: 1 }),
      this.notifications.unreadCount(caller.userId),
    ])

    return {
      since: previous?.toISOString() ?? null,
      assigned,
      notifications: {
        unread: unreadTotal,
        pageMentions: pageMentions?.unreadCount ?? 0,
        items: unread?.notifications ?? [],
      },
      watched,
      sprints,
      pages: {
        edited,
        starred: starred
          .slice(0, HOME_PAGES_MAX)
          .map(({ id, title, spaceId, spaceKey }) => ({ id, title, spaceId, spaceKey })),
      },
      recents,
    }
  }

  /** Les consultations récentes lisibles, pour la palette. */
  async recentViews(caller: AuthzCaller): Promise<HomeRecent[]> {
    const [projectIds, scope] = await Promise.all([
      this.authz.readableProjectIds(caller),
      this.authz.readableSpaceScope(caller),
    ])

    return this.recents.list(caller.userId, projectIds, scope, PALETTE_RECENTS)
  }

  /**
   * Note l'ouverture d'un ticket ou d'une page ; `false` quand la cible n'existe pas ou n'est pas lisible par la
   * personne, sans dire lequel des deux.
   */
  async record(caller: AuthzCaller, target: RecentTarget): Promise<boolean> {
    const readable =
      target.kind === 'issue'
        ? await this.issueReadable(caller, target.id)
        : (await this.authz.pageKeys(caller, { pageId: target.id }))?.has('page.read') === true
    if (!readable) {
      return false
    }
    await this.recents.record(caller.userId, target.kind, target.id)

    return true
  }

  private async issueReadable(caller: AuthzCaller, issueId: string): Promise<boolean> {
    const projectId = await this.blocks.issueProject(issueId)

    return projectId !== null && (await this.authz.can(caller, 'project.read', { projectId }))
  }
}
