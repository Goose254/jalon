// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../../database/prisma.service.js'

/** Lecture des versions pour la synchronisation des publications. */
@Injectable()
export class ReleaseSyncRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** La version à livrer du projet dont le nom est l'un de ceux-ci (comparaison sans tenir compte de la casse). */
  unreleasedVersion(
    projectId: string,
    names: readonly string[],
  ): Promise<{ id: string; name: string } | null> {
    return this.prisma.version.findFirst({
      where: {
        projectId,
        state: 'unreleased',
        nameKey: { in: names.map((name) => name.toLowerCase()) },
      },
      select: { id: true, name: true },
    })
  }
}
