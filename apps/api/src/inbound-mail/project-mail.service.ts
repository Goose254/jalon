// -- Imports bibliothèques --
import type { ProjectMailSettingsInput, ProjectMailView } from '@jalon/shared'
import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import { projectAddress } from './mail-address.js'
import { ProjectMailRepo } from './project-mail.repo.js'
import { generateAddressToken } from './reply-token.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { hashToken } from '../crypto/token.js'
import { SettingsService } from '../settings/settings.service.js'

/**
 * Le courriel entrant d'un projet : l'interrupteur, l'adresse et ce que deviennent les messages. Le jeton de l'adresse
 * est tiré au premier enregistrement et conservé chiffré ; le régénérer coupe l'ancienne adresse aussitôt.
 */
@Injectable()
export class ProjectMailService {
  private readonly logger = new Logger(ProjectMailService.name)

  constructor(
    private readonly repo: ProjectMailRepo,
    private readonly settings: SettingsService,
    private readonly box: SecretBoxService,
    private readonly audit: AuditService,
  ) {}

  async view(projectId: string): Promise<ProjectMailView> {
    const row = await this.repo.find(projectId)
    const base = await this.settings.value('mailIn.address')
    let address: string | null = null
    if (row !== null && base !== undefined) {
      try {
        address = projectAddress(base, this.box.open(row.tokenSealed))
      } catch {
        this.logger.error(
          `Adresse du projet ${projectId} illisible : la clé de chiffrement a changé.`,
        )
      }
    }

    return {
      enabled: row?.enabled ?? false,
      address,
      typeId: row?.typeId ?? null,
      applyTemplate: row?.applyTemplate ?? true,
      instanceEnabled: (await this.settings.value('mailIn.enabled')) === true,
    }
  }

  async save(
    caller: AuthzCaller,
    projectId: string,
    input: ProjectMailSettingsInput,
  ): Promise<ProjectMailView> {
    if (
      input.typeId !== null &&
      (!(await this.repo.typeBelongs(projectId, input.typeId)) ||
        (await this.repo.isSubtaskOrEpic(input.typeId)))
    ) {
      throw new BadRequestException('Requête invalide.')
    }
    await this.repo.save(projectId, input, this.newToken())
    await this.record(caller, 'project.mail_update', projectId, {
      enabled: input.enabled,
      typeId: input.typeId,
      applyTemplate: input.applyTemplate,
    })

    return this.view(projectId)
  }

  /** Tire un nouveau jeton : l'ancienne adresse ne mène plus nulle part. */
  async regenerate(caller: AuthzCaller, projectId: string): Promise<ProjectMailView> {
    await this.repo.replaceToken(projectId, this.newToken())
    await this.record(caller, 'project.mail_regenerate', projectId, {})

    return this.view(projectId)
  }

  private newToken(): { hash: string; sealed: string } {
    const token = generateAddressToken()
    let sealed: string
    try {
      sealed = this.box.seal(token)
    } catch {
      throw new ConflictException({
        statusCode: 409,
        message: 'La clé de chiffrement du serveur est absente.',
        reason: 'encryption_key_missing',
      })
    }

    return { hash: hashToken(token), sealed }
  }

  private async record(
    caller: AuthzCaller,
    action: string,
    projectId: string,
    data: Record<string, string | boolean | null>,
  ): Promise<void> {
    await this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'project',
      targetId: projectId,
      data: { projectId, ...data },
    })
  }
}
