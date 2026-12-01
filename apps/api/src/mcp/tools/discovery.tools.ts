// -- Imports bibliothèques --
import { ISSUE_PRIORITIES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { defineTool } from '../tool.types.js'
import { READ_ONLY, UNTRUSTED_NOTE, line, projectRef } from './shared.js'
import { paginateList } from '../../api-v1/core/pagination.js'
import { toSpace } from '../../api-v1/documents/document.dto.js'
import { listSpacesQuery } from '../../api-v1/documents/spaces.controller.js'
import { toProject } from '../../api-v1/projects/project.dto.js'
import { listProjectsQuery } from '../../api-v1/projects/projects.controller.js'
import { currentNarrowing } from '../../authz/narrowing.js'

const WHOAMI_LIST_MAX = 50

const whoami = defineTool({
  name: 'jalon_whoami',
  title: 'Who am I',
  description:
    'Call this first. Names the service account behind the token, what the token is narrowed to, and the projects and spaces it can reach with the permissions it holds there.',
  input: z.strictObject({}),
  annotations: READ_ONLY,
  run: async ({ principal, kit }) => {
    const [[account], projects, spaces] = await Promise.all([
      kit.users.findByIds([principal.userId]),
      kit.projects.list(principal, false),
      kit.spaces.list(principal, false),
    ])
    const narrowing = currentNarrowing()
    const keyOf = new Map([...projects, ...spaces].map((item) => [item.id, item.key]))
    const named = (ids: ReadonlySet<string> | null | undefined): string[] | null =>
      ids === null || ids === undefined ? null : [...ids].map((id) => keyOf.get(id) ?? id).sort()
    const data = {
      serviceAccount: { id: principal.userId, name: account?.displayName ?? null },
      instance: kit.origin,
      narrowing: {
        permissions: narrowing?.permissions == null ? null : [...narrowing.permissions].sort(),
        projects: named(narrowing?.projects),
        spaces: named(narrowing?.spaces),
      },
      projects: projects.slice(0, WHOAMI_LIST_MAX).map((project) => ({
        key: project.key,
        name: project.name,
        permissions: [...project.permissions].sort(),
      })),
      spaces: spaces.slice(0, WHOAMI_LIST_MAX).map((space) => ({
        id: space.id,
        key: space.key,
        name: space.name,
        projectId: space.projectId,
        permissions: [...space.permissions].sort(),
      })),
      truncated: projects.length > WHOAMI_LIST_MAX || spaces.length > WHOAMI_LIST_MAX,
    }
    const narrowed =
      narrowing === null ||
      (narrowing.permissions === null && narrowing.projects === null && narrowing.spaces === null)
        ? 'The token is not narrowed.'
        : `The token is narrowed: permissions ${data.narrowing.permissions?.join(', ') ?? 'all of the account'}; projects ${data.narrowing.projects?.join(', ') ?? 'all'}; spaces ${data.narrowing.spaces?.join(', ') ?? 'all'}.`

    return {
      text: [
        `Service account "${account?.displayName ?? 'unknown'}" on ${kit.origin}. ${narrowed}`,
        `Projects (${String(projects.length)}): ${projects.map((p) => line(p.key, `(${p.name})`)).join(', ') || 'none'}.`,
        `Spaces (${String(spaces.length)}): ${spaces.map((s) => line(s.key, s.id)).join(', ') || 'none'}.`,
        UNTRUSTED_NOTE,
      ].join('\n'),
      data,
    }
  },
})

const listProjects = defineTool({
  name: 'jalon_list_projects',
  title: 'List projects',
  description:
    'Projects the token can read, by key. Pass `cursor` from `nextCursor` for the next page.',
  input: listProjectsQuery,
  annotations: READ_ONLY,
  run: async ({ principal, kit }, query) => {
    const archived = query.archived === 'all' ? undefined : query.archived === 'true'
    const page = paginateList(
      await kit.projects.list(principal, archived),
      query,
      (item) => item.key,
    )
    const items = page.items.map(toProject)

    return {
      text: [
        `${String(items.length)} project(s)${page.nextCursor === null ? '' : `, more with cursor ${page.nextCursor}`}:`,
        ...items.map((p) => `- ${p.key}: ${p.name}`),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, nextCursor: page.nextCursor },
    }
  },
})

const getProject = defineTool({
  name: 'jalon_get_project',
  title: 'Get a project',
  description:
    'One project with what is needed to create and move tickets: its issue types, statuses, the status changes (transitions) between them, priorities and open versions.',
  input: z.strictObject({ project: projectRef }),
  annotations: READ_ONLY,
  run: async ({ principal, kit }, args) => {
    const projectId = await kit.project(principal, args.project, 'project.read')
    const [project, workflow, versions] = await Promise.all([
      kit.projects.get(principal, projectId),
      kit.workflow.get(projectId),
      kit.versions.list(projectId),
    ])
    const statusName = new Map(workflow.statuses.map((status) => [status.id, status.name]))
    const data = {
      project: toProject(project),
      issueTypes: workflow.types.map((type) => ({
        id: type.id,
        name: type.name,
        isEpic: type.isEpic,
      })),
      statuses: workflow.statuses.map((status) => ({
        id: status.id,
        name: status.name,
        category: status.category,
      })),
      transitions: workflow.transitions.map((transition) => ({
        id: transition.id,
        name: transition.name,
        from:
          transition.fromStatusId === null
            ? null
            : (statusName.get(transition.fromStatusId) ?? null),
        to: statusName.get(transition.toStatusId) ?? null,
      })),
      priorities: [...ISSUE_PRIORITIES],
      versions: versions.versions
        .filter((version) => version.state !== 'archived')
        .slice(0, 50)
        .map((version) => ({ id: version.id, name: version.name, state: version.state })),
    }

    return {
      text: [
        `Project ${project.key}: ${project.name}.`,
        `Issue types: ${data.issueTypes.map((t) => (t.isEpic ? `${t.name} (epic)` : t.name)).join(', ')}.`,
        `Statuses: ${data.statuses.map((s) => `${s.name} [${s.category}]`).join(', ')}.`,
        `Transitions: ${data.transitions.map((t) => `${t.from ?? 'any'} -> ${t.to ?? '?'}`).join('; ') || 'none'}.`,
        `Priorities: ${data.priorities.join(', ')}.`,
        UNTRUSTED_NOTE,
      ].join('\n'),
      data,
    }
  },
})

const listSpaces = defineTool({
  name: 'jalon_list_spaces',
  title: 'List document spaces',
  description:
    'Document spaces the token can read: standalone spaces and the knowledge base of readable projects. The space `id` is what the page tools take.',
  input: listSpacesQuery,
  annotations: READ_ONLY,
  run: async ({ principal, kit }, query) => {
    const archived = query.archived === 'all' ? undefined : query.archived === 'true'
    const page = paginateList(await kit.spaces.list(principal, archived), query, (item) => item.key)
    const items = page.items.map(toSpace)

    return {
      text: [
        `${String(items.length)} space(s)${page.nextCursor === null ? '' : `, more with cursor ${page.nextCursor}`}:`,
        ...items.map((space) => `- ${space.key} (${space.id}): ${space.name}`),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, nextCursor: page.nextCursor },
    }
  },
})

export const discoveryTools = [whoami, listProjects, getProject, listSpaces]
