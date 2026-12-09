// -- Imports bibliothèques --
import { PROJECT_ENTRY_TABS } from '@jalon/shared'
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
    entryTab: z
      .enum(PROJECT_ENTRY_TABS)
      .describe('Tab the project opens on for people who follow the project choice.'),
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
  entryTab: project.entryTab,
  permissions: [...project.permissions].sort(),
})
