/*
 * Les personnes qu'on peut désigner sur un projet, pour trouver par son nom l'identifiant d'un responsable. Seuls
 * le nom et l'identifiant sont servis.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { READ_ONLY, UNTRUSTED_NOTE, projectRef } from './shared.js'
import { PEOPLE_MAX } from '../../projects/project-people.service.js'
import { defineTool } from '../tool.types.js'

const listPeople = defineTool({
  name: 'jalon_list_people',
  title: 'List the people of a project',
  description: `The people of a project whose account id can be used as \`assigneeId\`, sorted by name. Only names and ids are served, at most ${String(PEOPLE_MAX)} of them. Service accounts are not listed: jalon_whoami gives the id of the caller.`,
  input: z.strictObject({
    project: projectRef,
    query: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe('Part of a name; case and accents are ignored.'),
  }),
  annotations: READ_ONLY,
  run: async ({ principal, kit }, args) => {
    const projectId = await kit.project(principal, args.project, 'project.read')
    const people = (await kit.people.list(projectId, args.query)).map((person) => ({
      id: person.id,
      name: person.displayName,
    }))
    const truncated = people.length === PEOPLE_MAX

    return {
      text: [
        `${String(people.length)} person(s):`,
        ...people.map((person) => `- ${person.name} (${person.id})`),
        UNTRUSTED_NOTE,
        ...(truncated
          ? [`Only the first ${String(PEOPLE_MAX)} are listed: narrow the list with \`query\`.`]
          : []),
      ].join('\n'),
      data: { project: args.project, people, truncated },
    }
  },
})

export const peopleTools = [listPeople]
