// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Changement d'adresse en attente : seule l'empreinte du jeton est conservée. */
export type PendingEmailChange = {
  id: string
  userId: string
  newEmail: string
  expiresAt: Date
}

/** Demandes de changement d'adresse ; une personne n'en a qu'une à la fois. */
@Injectable()
export class EmailChangeRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Remplace la demande en attente de la personne par celle-ci, dans une seule transaction. */
  async replace(
    userId: string,
    newEmail: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.emailChange.deleteMany({ where: { userId } }),
      this.prisma.emailChange.create({ data: { userId, newEmail, tokenHash, expiresAt } }),
    ])
  }

  /** Date de la demande en attente de la personne, ou `null`. */
  async latestCreatedAt(userId: string): Promise<Date | null> {
    const row = await this.prisma.emailChange.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })

    return row?.createdAt ?? null
  }

  findByHash(tokenHash: string): Promise<PendingEmailChange | null> {
    return this.prisma.emailChange.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, newEmail: true, expiresAt: true },
    })
  }

  /** Vrai quand la demande existait : un jeton ne sert qu'une fois, même sous deux requêtes simultanées. */
  async consume(id: string): Promise<boolean> {
    const result = await this.prisma.emailChange.deleteMany({ where: { id } })

    return result.count > 0
  }
}
