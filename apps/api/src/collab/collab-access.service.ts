// -- Imports bibliothèques --
import { COLLAB_CLOSE } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { CollabRepo } from './collab.repo.js'
import { AuthzService } from '../authz/authz.service.js'
import { UserService } from '../identity/user.service.js'
import { SessionService } from '../session/session.service.js'

/** Ce qu'on évalue : un compte, sa session et la page qu'il ouvre. */
export type CollabSubject = { userId: string; sessionId: string; pageId: string }

/** Verdict : la connexion reste ouverte (avec ou sans édition), ou elle se ferme avec ce code. */
export type CollabVerdict =
  { kind: 'open'; canEdit: boolean } | { kind: 'closed'; code: number; reason: string }

/**
 * Le seul juge de ce qu'une connexion de co-édition peut faire, à l'ouverture comme à chaque réévaluation : la
 * session est vivante et celle du compte, le compte est actif, la page existe et n'est pas archivée, le compte la
 * lit, et il l'édite quand il en a la clé, que son espace n'est pas archivé et que l'éventuelle restriction
 * d'édition le liste.
 */
@Injectable()
export class CollabAccessService {
  constructor(
    private readonly sessions: SessionService,
    private readonly users: UserService,
    private readonly authz: AuthzService,
    private readonly repo: CollabRepo,
  ) {}

  async evaluate(subject: CollabSubject): Promise<CollabVerdict> {
    const session = await this.sessions.read(subject.sessionId)
    if (session?.userId !== subject.userId) {
      return closed(COLLAB_CLOSE.unauthenticated, 'session')
    }
    const user = await this.users.findById(subject.userId)
    if (user?.status !== 'active') {
      return closed(COLLAB_CLOSE.unauthenticated, 'account')
    }
    const state = await this.repo.liveState(subject.pageId)
    if (state === null || state.archived) {
      return closed(COLLAB_CLOSE.forbidden, 'page')
    }
    const keys = await this.authz.pageKeys({ userId: subject.userId }, { pageId: subject.pageId })
    if (keys === null) {
      // Un compte désactivé pendant l'évaluation n'a plus de droits : c'est la session qui se ferme, pas l'accès.
      const current = await this.users.findById(subject.userId)

      return current?.status === 'active'
        ? closed(COLLAB_CLOSE.forbidden, 'access')
        : closed(COLLAB_CLOSE.unauthenticated, 'account')
    }

    // Un dossier n'a pas de contenu à co-éditer.
    if (state.folder) {
      return closed(COLLAB_CLOSE.forbidden, 'folder')
    }

    return { kind: 'open', canEdit: keys.has('page.edit') && !state.spaceArchived }
  }
}

const closed = (code: number, reason: string): CollabVerdict => ({ kind: 'closed', code, reason })
