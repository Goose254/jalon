// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { ProjectView } from '../../projects/project.types.js'
import { actorSchema, dateTime, isoOrNull, toActor } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

export const projectSchema = z
  .object({
    id: z.uuid(),
    key: z.string().describe('Project key, for example `PROJ`.'),
    name: z.string(),
    description: z.string(),
    category: z.string().nullable(),
    lead: actorSchema.nullable(),
    archivedAt: dateTime.nullable(),
    createdAt: dateTime,
    sprintsEnabled: z.boolean(),
    permissions: z.array(z.string()).describe('Permission keys the token holds on this project.'),
  })
  .meta({ id: 'Project' })

export const projectPageSchema = pageOf(projectSchema, 'ProjectPage')

export const toProject = (project: ProjectView): z.infer<typeof projectSchema> => ({
  id: project.id,
  key: project.key,
  name: project.name,
  description: project.description,
  category: project.category,
  lead: toActor(project.lead),
  archivedAt: isoOrNull(project.archivedAt),
  createdAt: project.createdAt.toISOString(),
  sprintsEnabled: project.sprintsEnabled,
  permissions: [...project.permissions].sort(),
})
