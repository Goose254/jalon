// -- Imports bibliothèques --
import { keysValidInScope } from '@jalon/shared'
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { AccessRequestRepo } from './access-request.repo.js'
import type {
  AccessRequestRow,
  AccessRequestStatus,
  DecisionResult,
  NewAccessRequest,
  RecordedRequest,
} from './access-request.types.js'
import { AuditService } from '../audit/audit.service.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { LanguageService } from '../i18n/language.service.js'

/** Demandes d'accès de personnes que le fournisseur d'identité connaît mais que l'instance n'a pas invitées. */
@Injectable()
export class AccessRequestService {
  constructor(
    private readonly requests: AccessRequestRepo,
    private readonly audit: AuditService,
    private readonly policy: GrantPolicy,
    private readonly languages: LanguageService,
  ) {}

  list(status?: AccessRequestStatus): Promise<AccessRequestRow[]> {
    return this.requests.list(status)
  }

  /** Enregistre la demande d'une identité inconnue ; une demande déjà en attente ou refusée n'en crée pas de seconde. */
  record(input: NewAccessRequest): Promise<RecordedRequest> {
    return this.requests.record(input)
  }

  /**
   * Approuve : le compte actif et son identité sont créés, ou, quand l'adresse a déjà un compte de personne actif,
   * l'identité lui est rattachée. Rattacher à un compte administrateur de l'instance exige de tenir toutes les
   * clés d'instance, comme les autres actions sur un tel compte : c'est donner une entrée dans ce compte.
   */
  async approve(id: string, deciderId: string): Promise<AccessRequestRow> {
    const result = await this.requests.approve(
      id,
      deciderId,
      await this.holdsEveryInstanceKey(deciderId),
      await this.languages.instance(),
    )
    const request = this.settle(result)
    await this.audit.record({
      actorId: deciderId,
      action: 'access_request.approve',
      targetType: 'access_request',
      targetId: id,
      data: {
        userId: result.kind === 'decided' ? result.userId : null,
        linkedTo: result.kind === 'decided' ? result.linkedTo : null,
      },
    })

    return request
  }

  async refuse(id: string, deciderId: string): Promise<AccessRequestRow> {
    const request = this.settle(await this.requests.refuse(id, deciderId))
    await this.audit.record({
      actorId: deciderId,
      action: 'access_request.refuse',
      targetType: 'access_request',
      targetId: id,
    })

    return request
  }

  private async holdsEveryInstanceKey(userId: string): Promise<boolean> {
    try {
      await this.policy.assertCanGrant({ userId }, keysValidInScope('instance'))

      return true
    } catch (error) {
      if (error instanceof ForbiddenException) {
        return false
      }
      throw error
    }
  }

  private settle(result: DecisionResult): AccessRequestRow {
    switch (result.kind) {
      case 'decided':
        return result.request
      case 'not_found':
        throw new NotFoundException()
      case 'forbidden':
        throw new ForbiddenException()
      default:
        throw new ConflictException({
          statusCode: 409,
          message: 'Action impossible dans cet état.',
        })
    }
  }
}
