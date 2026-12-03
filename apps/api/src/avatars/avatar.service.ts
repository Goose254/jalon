// -- Imports bibliothèques --
import type { Readable } from 'node:stream'
import { Readable as ReadableStream } from 'node:stream'

import { AVATAR_UPLOAD_MAX_BYTES } from '@jalon/shared'
import type { AvatarPreset } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AvatarRepo } from './avatar.repo.js'
import type { StoredAvatar } from './avatar.repo.js'
import { AvatarImageError, inspectAvatarImage } from './image-header.js'
import { AttachmentMissingError, AttachmentStorage } from '../attachments/attachment-storage.js'
import { AuditService } from '../audit/audit.service.js'

/**
 * Avatar d'une personne. Une image déposée est contrôlée en entier avant d'être rangée (voir `image-header.ts`), puis
 * rangée par le stockage des pièces jointes sous une clé générée : une seule par compte, la précédente est effacée
 * une fois la base à jour. Le serveur ne transforme jamais l'image.
 */
@Injectable()
export class AvatarService {
  constructor(
    private readonly avatars: AvatarRepo,
    private readonly storage: AttachmentStorage,
    private readonly audit: AuditService,
  ) {}

  async uploadImage(userId: string, bytes: Buffer, ip: string | null): Promise<void> {
    let info
    try {
      info = inspectAvatarImage(bytes)
    } catch (error) {
      if (error instanceof AvatarImageError) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Image refusée.',
          reason: error.reason,
        })
      }
      throw error
    }
    const stored = await this.storage.save(
      ReadableStream.from([info.bytes]),
      AVATAR_UPLOAD_MAX_BYTES,
    )
    let previous
    try {
      previous = await this.avatars.setImage(userId, {
        storageKey: stored.key,
        contentType: info.type,
        size: stored.size,
        sha256: stored.sha256,
      })
    } catch (error) {
      await this.storage.remove(stored.key)
      throw error
    }
    if (previous === undefined) {
      await this.storage.remove(stored.key)
      throw new NotFoundException()
    }
    await this.discard(previous)
    await this.record(userId, userId, 'account.avatar.image', ip)
  }

  async choosePreset(userId: string, preset: AvatarPreset, ip: string | null): Promise<void> {
    const previous = await this.avatars.setPreset(userId, preset)
    if (previous === undefined) {
      throw new NotFoundException()
    }
    await this.discard(previous)
    await this.record(userId, userId, 'account.avatar.preset', ip, { preset })
  }

  /** Retour aux initiales, par la personne elle-même ou, pour une image qu'il faut retirer, par un administrateur. */
  async clear(actorId: string, userId: string, ip: string | null): Promise<void> {
    const previous = await this.avatars.clear(userId)
    if (previous === undefined) {
      throw new NotFoundException()
    }
    await this.discard(previous)
    await this.record(
      actorId,
      userId,
      actorId === userId ? 'account.avatar.cleared' : 'user.avatar.removed',
      ip,
    )
  }

  /** Le fichier d'une personne : son type exact et son flux ; 404 quand elle n'en a pas. */
  async open(userId: string): Promise<{ avatar: StoredAvatar; stream: Readable }> {
    const avatar = await this.avatars.findImage(userId)
    if (avatar === null) {
      throw new NotFoundException()
    }
    try {
      return { avatar, stream: await this.storage.open(avatar.storageKey) }
    } catch (error) {
      if (error instanceof AttachmentMissingError) {
        throw new NotFoundException()
      }
      throw error
    }
  }

  private async discard(key: string | null): Promise<void> {
    if (key !== null) {
      await this.storage.remove(key)
    }
  }

  private record(
    actorId: string,
    userId: string,
    action: string,
    ip: string | null,
    data?: Record<string, string>,
  ): Promise<void> {
    return this.audit.record({
      actorId,
      action,
      targetType: 'user',
      targetId: userId,
      data,
      ip,
    })
  }
}
