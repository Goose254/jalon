// -- Imports bibliothèques --
import { GUEST_SHARE_MAX_DAYS, SHARES_PER_GUEST_MAX } from '@jalon/shared'
import type { GuestShareInput, GuestSharesSummary } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { GuestMailService } from './guest-mail.service.js'
import { GuestScopeRepo } from './guest-scope.repo.js'
import type { GuestScopeRef, GuestTarget } from './guest-scope.repo.js'
import { toShareView } from './guest-views.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { IssueRepo } from '../issues/issue.repo.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

const DAY_MS = 24 * 60 * 60 * 1000

/** Un élément tel que le partage le voit : sa cible, sa portée, son nom dans un courriel, et s'il se partage. */
type Shareable = {
  target: GuestTarget
  scope: GuestScopeRef
  label: string
  /** Motif de refus d'un nouveau partage, ou `null`. */
  refusal: 'issue_archived' | 'page_restricted' | 'page_not_shareable' | null
}

/**
 * Partages d'un ticket ou d'une page avec des invités, vus par les membres. Lire le nombre de partages vivants
 * demande de lire l'élément ; voir la liste, partager ou révoquer demande `project.guests.manage` sur sa portée, que
 * la route vérifie. Partager exige en plus les deux interrupteurs, un invité connu de la portée et actif, et un
 * élément qui se partage : ni archivé, ni sous une restriction de lecture.
 */
@Injectable()
export class GuestShareService {
  constructor(
    private readonly scopes: GuestScopeRepo,
    private readonly issues: IssueRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly guestSwitch: GuestSwitchService,
    private readonly mails: GuestMailService,
  ) {}

  async issueSummary(
    caller: AuthzCaller,
    projectId: string,
    number: number,
  ): Promise<GuestSharesSummary> {
    const item = await this.issue(projectId, number)
    const canManage = await this.authz.can(caller, 'project.guests.manage', { projectId })

    return this.summary(item, canManage)
  }

  async pageSummary(caller: AuthzCaller, pageId: string): Promise<GuestSharesSummary> {
    const item = await this.page(pageId)
    const keys = await this.authz.pageKeys(caller, { pageId })

    return this.summary(item, keys?.has('project.guests.manage') === true)
  }

  async shareIssue(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    input: GuestShareInput,
  ): Promise<GuestSharesSummary> {
    return this.share(caller, await this.issue(projectId, number), input)
  }

  async sharePage(
    caller: AuthzCaller,
    pageId: string,
    input: GuestShareInput,
  ): Promise<GuestSharesSummary> {
    if (input.level !== 'read') {
      throw conflict('page_not_shareable')
    }

    return this.share(caller, await this.page(pageId), input)
  }

  async revokeIssue(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    shareId: string,
  ): Promise<GuestSharesSummary> {
    return this.revoke(caller, await this.issue(projectId, number), shareId)
  }

  async revokePage(
    caller: AuthzCaller,
    pageId: string,
    shareId: string,
  ): Promise<GuestSharesSummary> {
    return this.revoke(caller, await this.page(pageId), shareId)
  }

  /** Nombre de partages vivants du ticket ; zéro quand l'instance n'accepte pas d'invités. */
  async liveIssueCount(issueId: string, projectId: string): Promise<number> {
    return (await this.guestSwitch.enabled())
      ? this.scopes.liveCount({ kind: 'issue', issueId, projectId }, new Date())
      : 0
  }

  private async summary(item: Shareable, canManage: boolean): Promise<GuestSharesSummary> {
    const now = new Date()
    if (!(await this.guestSwitch.enabled())) {
      return { liveCount: 0, canManage: false, shares: [], candidates: [] }
    }
    const liveCount = await this.scopes.liveCount(item.target, now)
    if (!canManage) {
      return { liveCount, canManage, shares: [], candidates: [] }
    }

    return {
      liveCount,
      canManage,
      shares: (await this.scopes.targetShares(item.target, now)).map(toShareView),
      candidates: await this.scopes.candidates(item.scope),
    }
  }

  private async share(
    caller: AuthzCaller,
    item: Shareable,
    input: GuestShareInput,
  ): Promise<GuestSharesSummary> {
    const now = new Date()
    if (!(await this.guestSwitch.enabled()) || (await this.scopes.switchOf(item.scope)) !== true) {
      throw conflict('guests_disabled')
    }
    if (item.refusal !== null) {
      throw conflict(item.refusal)
    }
    const guest = await this.scopes.guestOf(input.guestId)
    if (guest === null || !(await this.scopes.isScopeGuest(input.guestId, item.scope))) {
      throw conflict('guest_unknown')
    }
    if (guest.status === 'deactivated') {
      throw conflict('guest_inactive')
    }
    const expiresAt = expiryOf(input.expiresAt ?? null, now)
    const existing = (await this.scopes.targetShares(item.target, now)).some(
      (share) => share.guestId === input.guestId,
    )
    if (!existing && (await this.scopes.countGuestShares(input.guestId)) >= SHARES_PER_GUEST_MAX) {
      throw conflict('guest_share_limit')
    }
    const shareId = await this.scopes.upsertShare({
      guestId: input.guestId,
      target: item.target,
      level: input.level,
      expiresAt,
      createdById: caller.userId,
    })
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.share_created',
      targetType: 'guest_share',
      targetId: shareId,
      data: {
        guestId: input.guestId,
        ...targetData(item.target),
        level: input.level,
        expiresAt: expiresAt?.toISOString() ?? null,
      },
    })
    if (!existing) {
      await this.mails.shared(guest, item.label)
    }

    return this.summary(item, true)
  }

  private async revoke(
    caller: AuthzCaller,
    item: Shareable,
    shareId: string,
  ): Promise<GuestSharesSummary> {
    const guestId = await this.scopes.shareGuest(shareId, item.target)
    if (guestId === null || !(await this.scopes.revokeShare(shareId, item.target, new Date()))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.share_revoked',
      targetType: 'guest_share',
      targetId: shareId,
      data: { guestId, ...targetData(item.target), reason: 'manual' },
    })

    return this.summary(item, true)
  }

  private async issue(projectId: string, number: number): Promise<Shareable> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return {
      target: { kind: 'issue', issueId: issue.id, projectId },
      scope: { kind: 'project', projectId },
      label: `${issue.key} ${issue.title}`,
      refusal: issue.archivedAt === null ? null : 'issue_archived',
    }
  }

  private async page(pageId: string): Promise<Shareable> {
    const page = await this.scopes.pageTarget(pageId)
    if (page === null) {
      throw new NotFoundException()
    }

    return {
      target: { kind: 'page', pageId, spaceId: page.spaceId },
      scope:
        page.projectId === null
          ? { kind: 'space', spaceId: page.spaceId }
          : { kind: 'project', projectId: page.projectId },
      label: page.title,
      refusal:
        !page.isPage || page.archived
          ? 'page_not_shareable'
          : page.restricted
            ? 'page_restricted'
            : null,
    }
  }
}

/** Échéance d'un partage : dans le futur, et pas au-delà de la borne. */
const expiryOf = (value: string | null, now: Date): Date | null => {
  if (value === null) {
    return null
  }
  const date = new Date(value)
  if (date <= now || date.getTime() - now.getTime() > GUEST_SHARE_MAX_DAYS * DAY_MS) {
    throw new BadRequestException('Requête invalide.')
  }

  return date
}

const targetData = (target: GuestTarget): { issueId: string } | { pageId: string } =>
  target.kind === 'issue' ? { issueId: target.issueId } : { pageId: target.pageId }
