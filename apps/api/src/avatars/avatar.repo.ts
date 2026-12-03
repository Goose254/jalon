// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** L'image déposée d'un compte : sa clé de stockage, son type reconnu et sa taille. */
export type StoredAvatar = { storageKey: string; contentType: string; size: number }

export type NewAvatarImage = StoredAvatar & { sha256: string }

/**
 * Avatar des comptes : la sorte, le nom d'image intégrée, la version et l'image déposée. Chaque changement incrémente
 * la version et rend la clé du fichier qu'il remplace, que l'appelant efface une fois la base à jour. Seules les
 * personnes actives ont un avatar : un compte de service garde celui de l'application.
 */
@Injectable()
export class AvatarRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Image déposée d'une personne active, ou `null`. */
  async findImage(userId: string): Promise<StoredAvatar | null> {
    const row = await this.prisma.userAvatarImage.findFirst({
      where: { userId, user: { kind: 'person', status: 'active', avatarKind: 'image' } },
      select: { storageKey: true, contentType: true, size: true },
    })

    return row
  }

  /** Pose l'image ; rend la clé de l'image remplacée (`undefined` quand la personne n'existe pas ou n'est pas active). */
  setImage(userId: string, image: NewAvatarImage): Promise<string | null | undefined> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: userId, kind: 'person', status: 'active' },
        select: { id: true, avatarImage: { select: { storageKey: true } } },
      })
      if (user === null) {
        return undefined
      }
      await tx.userAvatarImage.upsert({
        where: { userId },
        create: { userId, ...image },
        update: { ...image, createdAt: new Date() },
      })
      await tx.user.update({
        where: { id: userId },
        data: { avatarKind: 'image', avatarPreset: null, avatarVersion: { increment: 1 } },
      })

      return user.avatarImage?.storageKey ?? null
    })
  }

  /** Choisit une image intégrée ; rend la clé de l'image déposée qu'elle remplace. */
  setPreset(userId: string, preset: string): Promise<string | null | undefined> {
    return this.replace(userId, { avatarKind: 'preset', avatarPreset: preset })
  }

  /** Revient aux initiales ; rend la clé de l'image déposée qui disparaît. */
  clear(userId: string): Promise<string | null | undefined> {
    return this.replace(userId, { avatarKind: 'initials', avatarPreset: null })
  }

  private replace(
    userId: string,
    data: { avatarKind: 'initials' | 'preset'; avatarPreset: string | null },
  ): Promise<string | null | undefined> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: userId, kind: 'person' },
        select: { id: true, avatarImage: { select: { storageKey: true } } },
      })
      if (user === null) {
        return undefined
      }
      await tx.userAvatarImage.deleteMany({ where: { userId } })
      await tx.user.update({
        where: { id: userId },
        data: { ...data, avatarVersion: { increment: 1 } },
      })

      return user.avatarImage?.storageKey ?? null
    })
  }
}
