// -- Imports bibliothèques --
import type { HomeLayout } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/** Ce que l'accueil lit du compte : la disposition enregistrée, brute, et le fuseau choisi. */
export type HomeAccount = { layout: unknown; timeZone: string | null }

/** La disposition de l'accueil d'une personne : chaque lecture et chaque écriture ne touchent que sa propre ligne. */
@Injectable()
export class HomeLayoutRepo {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<HomeAccount> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { homeLayout: true, timeZone: true },
    })

    return { layout: user?.homeLayout ?? null, timeZone: user?.timeZone ?? null }
  }

  /** `null` rétablit la disposition d'origine. */
  async write(userId: string, layout: HomeLayout | null): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { homeLayout: layout === null ? Prisma.DbNull : (layout as Prisma.InputJsonObject) },
    })
  }
}
