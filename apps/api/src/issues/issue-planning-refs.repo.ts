// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Sprints et versions d'un projet, pour nommer la référence d'une écriture de ticket : toute lecture est bornée par le projet. */
@Injectable()
export class PlanningRefsRepo {
  constructor(private readonly prisma: PrismaService) {}

  sprint(projectId: string, id: string): Promise<{ id: string; name: string } | null> {
    return this.prisma.sprint.findFirst({
      where: { id, projectId },
      select: { id: true, name: true },
    })
  }

  fixVersion(projectId: string, id: string): Promise<{ id: string; name: string } | null> {
    return this.prisma.version.findFirst({
      where: { id, projectId },
      select: { id: true, name: true },
    })
  }
}
