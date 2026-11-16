// -- Imports bibliothèques --
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'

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

/** Demandes d'accès de personnes que le fournisseur d'identité connaît mais que l'instance n'a pas invitées. */
@Injectable()
export class AccessRequestService {
  constructor(
    private readonly requests: AccessRequestRepo,
    private readonly audit: AuditService,
  ) {}

  list(status?: AccessRequestStatus): Promise<AccessRequestRow[]> {
    return this.requests.list(status)
  }

  /** Enregistre la demande d'une identité inconnue ; une demande déjà en attente ou refusée n'en crée pas de seconde. */
  record(input: NewAccessRequest): Promise<RecordedRequest> {
    return this.requests.record(input)
  }

  /** Approuve : le compte actif et son identité sont créés, la prochaine connexion du fournisseur est admise. */
  async approve(id: string, deciderId: string): Promise<AccessRequestRow> {
    const result = await this.requests.approve(id, deciderId)
    const request = this.settle(result)
    await this.audit.record({
      actorId: deciderId,
      action: 'access_request.approve',
      targetType: 'access_request',
      targetId: id,
      data: { userId: result.kind === 'decided' ? result.userId : null },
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

  private settle(result: DecisionResult): AccessRequestRow {
    switch (result.kind) {
      case 'decided':
        return result.request
      case 'not_found':
        throw new NotFoundException()
      default:
        throw new ConflictException({
          statusCode: 409,
          message: 'Action impossible dans cet état.',
        })
    }
  }
}
