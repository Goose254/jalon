// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { SCOPE_CHECK_SELECT, liveShareWhere, stillInScope } from './guest-live.repo.js'
import { PrismaService } from '../database/prisma.service.js'

/** Un invité à prévenir par courriel, avec sa langue et son choix de recevoir des courriels. */
export type GuestRecipient = {
  shareId: string
  id: string
  email: string
  language: string
  guestMail: boolean
}

/** Les destinataires des courriels aux invités : seuls ceux dont un partage du ticket est vivant. */
@Injectable()
export class GuestRecipientRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Les invités dont un partage vivant vise le ticket : ceux qu'un courriel peut prévenir. */
  async recipientsOf(issueId: string, now: Date): Promise<GuestRecipient[]> {
    const rows = await this.prisma.guestShare.findMany({
      where: { issueId, ...liveShareWhere(now) },
      select: {
        id: true,
        ...SCOPE_CHECK_SELECT,
        guest: { select: { id: true, email: true, language: true, guestMail: true } },
      },
    })

    return rows.filter(stillInScope).map((row) => ({ shareId: row.id, ...row.guest }))
  }
}
