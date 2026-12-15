// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { UserRepo } from './user.repo.js'
import type { AccountIdentity, SignInAccount, UserRecord, UserStatus } from './user.types.js'
import { AuthzService } from '../authz/authz.service.js'
import { ConnectionService } from '../oauth/connection.service.js'
import { SessionService } from '../session/session.service.js'

@Injectable()
export class UserService {
  constructor(
    private readonly users: UserRepo,
    private readonly sessions: SessionService,
    private readonly authz: AuthzService,
    private readonly connections: ConnectionService,
  ) {}

  findById(id: string): Promise<UserRecord | null> {
    return this.users.findById(id)
  }

  /** Les adresses sont stockées en minuscules : la recherche l'est aussi. */
  findByEmail(email: string): Promise<UserRecord | null> {
    return this.users.findByEmail(email.trim().toLowerCase())
  }

  /** La personne ou l'invité qui se connecte ou porte la session ; voir `UserRepo.findSignInById`. */
  findSignInById(id: string): Promise<SignInAccount | null> {
    return this.users.findSignInById(id)
  }

  /** Même lecture par l'adresse, comparée en minuscules. */
  findSignInByEmail(email: string): Promise<SignInAccount | null> {
    return this.users.findSignInByEmail(email.trim().toLowerCase())
  }

  /** Identité d'affichage des comptes donnés ; un compte supprimé n'y figure pas. */
  findByIds(ids: readonly string[]): Promise<AccountIdentity[]> {
    return this.users.findByIds(ids)
  }

  hasActiveInstanceAdmin(): Promise<boolean> {
    return this.users.hasActiveInstanceAdmin()
  }

  /** Note la date de la dernière connexion réussie. */
  touchLastSignIn(id: string, at: Date = new Date()): Promise<void> {
    return this.users.touchLastSignIn(id, at)
  }

  /** Change le statut ; une désactivation révoque aussitôt toutes les sessions et tous les assistants du compte. */
  async setStatus(id: string, status: UserStatus): Promise<UserRecord | null> {
    const user = await this.users.updateStatus(id, status)
    if (user !== null) {
      await this.authz.accountChanged(id)
    }
    if (user !== null && status === 'deactivated') {
      await this.sessions.destroyAll(id)
      await this.connections.revokeAll(id, { actorId: null, reason: 'deactivated' })
    }

    return user
  }
}
