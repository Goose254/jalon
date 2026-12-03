// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { MoveTarget } from './move.types.js'
import { PrismaService } from '../../database/prisma.service.js'
import { loadDefinitions } from '../../fields/field-definitions.repo.js'
import type { CustomFieldView } from '../../fields/fields.types.js'

/** Lecture du projet de destination d'un déplacement : son identité, ses types et ses statuts. */
@Injectable()
export class MoveTargetRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** `null` quand le projet n'existe pas. */
  async find(projectId: string): Promise<MoveTarget | null> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        key: true,
        name: true,
        issueTypes: {
          select: { id: true, name: true, isEpic: true, isSubtask: true },
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        },
        issueStatuses: {
          select: { id: true, name: true, category: true },
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        },
      },
    })
    if (project === null) {
      return null
    }
    const { issueTypes, issueStatuses, ...identity } = project

    return { project: identity, types: issueTypes, statuses: issueStatuses }
  }

  /** Les champs personnalisés du projet, archivés compris. */
  fields(projectId: string): Promise<CustomFieldView[]> {
    return loadDefinitions(this.prisma, projectId)
  }

  /** Les enfants du ticket qui ne sont pas des sous-tâches : un epic les laisse derrière lui. */
  countPlainChildren(parentId: string): Promise<number> {
    return this.prisma.issue.count({ where: { parentId, type: { isSubtask: false } } })
  }
}
