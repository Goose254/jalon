// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../../database/prisma.service.js'

@Injectable()
export class ActionsRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Le nom affiché du compte : c'est tout ce que GitLab apprend de la personne qui demande. */
  async displayName(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true },
    })

    return user?.displayName ?? ''
  }
}
