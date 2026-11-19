// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Une page vue par les webhooks : son titre, sa clé d'espace, son projet (base de connaissances) et sa visibilité. */
export type PageInfo = {
  id: string
  title: string
  spaceKey: string
  /** Le projet dont la page est dans la base de connaissances, `null` pour un espace autonome. */
  projectId: string | null
  /** Vrai quand la lecture de la page ou d'un de ses ancêtres est restreinte. */
  restricted: boolean
}

/** Ce que l'écouteur lit pour construire une charge. */
export type ActorInfo = { displayName: string; kind: 'user' | 'service_account' }

@Injectable()
export class WebhookContextRepo {
  constructor(private readonly prisma: PrismaService) {}

  async project(id: string): Promise<{ id: string; key: string } | null> {
    return this.prisma.project.findUnique({ where: { id }, select: { id: true, key: true } })
  }

  /** Le nom affiché de l'auteur et son genre : une personne ou un compte de service. */
  async actor(userId: string): Promise<ActorInfo | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { displayName: true, kind: true },
    })

    return user === null
      ? null
      : {
          displayName: user.displayName,
          kind: user.kind === 'service_account' ? 'service_account' : 'user',
        }
  }

  /** La page vue par les webhooks ; un dossier n'émet aucun événement, il se lit comme une page absente. */
  async page(id: string): Promise<PageInfo | null> {
    const row = await this.prisma.page.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        kind: true,
        viewRestrictionRootId: true,
        space: { select: { key: true, projectId: true } },
      },
    })

    return row === null || row.kind === 'folder'
      ? null
      : {
          id: row.id,
          title: row.title,
          spaceKey: row.space.key,
          projectId: row.space.projectId,
          restricted: row.viewRestrictionRootId !== null,
        }
  }
}
