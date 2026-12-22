/*
 * Le même changement sur plusieurs tickets : chaque clé est lue avec le contrôle d'un outil de lecture, les tickets sont
 * groupés par projet, et le service de l'action en lot applique l'écriture ordinaire à chacun. La réponse dit, clé par
 * clé, ce qui est fait, ignoré avec sa raison, ou en échec.
 */

// -- Imports bibliothèques --
import { NotFoundException } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { UPDATES, defined, ticketKey } from './shared.js'
import { matches, updateFields } from './ticket-fields.js'
import { bulkAction, bulkBody } from '../../issue-actions/bulk/bulk.schemas.js'
import type { BulkActionBody, BulkBody } from '../../issue-actions/bulk/bulk.schemas.js'
import type { BulkOutcome } from '../../issue-actions/bulk/bulk.types.js'
import { InputProblem, judge } from '../mcp-errors.js'
import { MCP_BULK_MAX } from '../mcp.constants.js'
import { defineTool } from '../tool.types.js'
import type { ToolContext } from '../tool.types.js'

type Status = BulkOutcome['status']

type Result = { key: string; status: Status; reason: string | null }

/** Les tickets d'un projet : leur clé et leur identifiant. */
type Target = { key: string; id: string }

/** Ce qui sera fait pour un projet : l'appel du service, ou la raison d'ignorer tous ses tickets. */
type Plan =
  { targets: Target[]; skip: string } | { targets: Target[]; projectId: string; body: BulkBody }

const labels = bulkAction.options[2].shape

const input = z.strictObject({
  tickets: z
    .array(ticketKey)
    .min(1)
    .max(MCP_BULK_MAX)
    .describe(
      `Keys of the tickets to change, at most ${String(MCP_BULK_MAX)}; duplicates are ignored.`,
    ),
  status: z.string().min(1).max(100).optional().describe('Target status name or id.'),
  assigneeId: updateFields.assigneeId,
  priority: updateFields.priority,
  addLabels: labels.add.describe('Labels to add.'),
  removeLabels: labels.remove.describe('Labels to remove.'),
  fixVersion: updateFields.fixVersion,
  confirmSubtasks: z
    .boolean()
    .optional()
    .describe('With `status`: also moves the open sub-tasks of a parent to a done status.'),
  dryRun: z
    .boolean()
    .optional()
    .describe('With `status` only: says what would happen to each ticket without changing any.'),
})

type Args = z.infer<typeof input>

/** Le changement demandé, avec le nom qu'en donne le texte ; refuse une saisie qui n'en porte pas exactement un. */
const requestedChange = (args: Args): string => {
  const changes = [
    args.status !== undefined ? 'status' : null,
    args.assigneeId !== undefined ? 'assignee' : null,
    args.priority !== undefined ? 'priority' : null,
    args.addLabels !== undefined || args.removeLabels !== undefined ? 'labels' : null,
    args.fixVersion !== undefined ? 'fix version' : null,
  ].filter((change) => change !== null)
  if (changes.length !== 1) {
    throw new InputProblem([
      'give exactly one change among status, assigneeId, priority, addLabels/removeLabels, fixVersion',
    ])
  }
  if (args.status === undefined) {
    const lone =
      args.dryRun === true
        ? 'dryRun'
        : args.confirmSubtasks !== undefined
          ? 'confirmSubtasks'
          : null
    if (lone !== null) {
      throw new InputProblem([`${lone}: only applies with status`])
    }
  }

  return changes[0] as string
}

/** L'action du service pour un projet, ou la raison d'ignorer ses tickets quand un nom n'y existe pas. */
const actionFor = async (
  context: ToolContext,
  projectId: string,
  args: Args,
): Promise<BulkActionBody | string> => {
  const { kit } = context
  if (args.status !== undefined) {
    const status = (await kit.workflow.get(projectId)).statuses.find((item) =>
      matches(args.status as string, item),
    )

    return status === undefined
      ? 'unknown_status'
      : {
          kind: 'status',
          statusId: status.id,
          ...defined({ confirmSubtasks: args.confirmSubtasks }),
        }
  }
  if (args.fixVersion !== undefined) {
    if (args.fixVersion === null) {
      return { kind: 'version', versionId: null }
    }
    const version = (await kit.versions.list(projectId)).versions.find((item) =>
      matches(args.fixVersion as string, item),
    )

    return version === undefined ? 'unknown_version' : { kind: 'version', versionId: version.id }
  }
  if (args.assigneeId !== undefined) {
    return { kind: 'assignee', assigneeId: args.assigneeId }
  }
  if (args.priority !== undefined) {
    return { kind: 'priority', priority: args.priority }
  }

  return { kind: 'labels', ...defined({ add: args.addLabels, remove: args.removeLabels }) }
}

/** Les tickets lisibles, groupés par projet ; une clé sans ticket lisible est rendue à part. */
const resolve = async (
  context: ToolContext,
  keys: readonly string[],
): Promise<{ byProject: Map<string, Target[]>; missing: Set<string> }> => {
  const { principal, kit } = context
  const byProject = new Map<string, Target[]>()
  const missing = new Set<string>()
  for (const key of keys) {
    try {
      const { projectId, number } = await kit.ticket(principal, key, 'project.read')
      const { id } = await kit.issues.get(projectId, number)
      byProject.set(projectId, [...(byProject.get(projectId) ?? []), { key, id }])
    } catch (error) {
      if (!(error instanceof NotFoundException)) {
        throw error
      }
      missing.add(key)
    }
  }

  return { byProject, missing }
}

const bulkUpdateTickets = defineTool({
  name: 'jalon_bulk_update_tickets',
  title: 'Change several tickets at once',
  description: `Applies one change to up to ${String(MCP_BULK_MAX)} tickets given by key, which may belong to different projects: the status (name or id; resolved in each project), the assignee (\`assigneeId\`, null to unassign), the priority, labels to add and/or remove, or the fix version (name or id, null to clear). Give exactly one change. Each ticket is judged on its own, through the ordinary write: nothing is all-or-nothing. The answer says per ticket whether it was done, skipped or failed, with the reason: \`unchanged\` (already as asked), \`forbidden\` (the token may not make this change), \`not_found\` (unknown or unreadable key), \`transition_not_allowed\` (no allowed transition to that status), \`subtasks_not_done\` (open sub-tasks: retry with \`confirmSubtasks\`), \`stale\` (the ticket changed meanwhile: failed, read it and retry), \`unknown_status\` or \`unknown_version\` (the name does not exist in that project). \`dryRun\` works with \`status\` only and changes nothing. This tool never deletes or archives.`,
  input,
  annotations: UPDATES,
  run: async (context, args) => {
    const { kit, principal } = context
    const change = requestedChange(args)
    const keys = [...new Set(args.tickets.map((key) => key.toUpperCase()))]
    const { byProject, missing } = await resolve(context, keys)
    const dryRun = args.dryRun === true

    // Tous les corps sont jugés avant la première écriture : une saisie refusée n'en laisse aucune.
    const plans: Plan[] = []
    for (const [projectId, targets] of byProject) {
      const action = await actionFor(context, projectId, args)
      plans.push(
        typeof action === 'string'
          ? { targets, skip: action }
          : {
              targets,
              projectId,
              body: judge(bulkBody, {
                ids: targets.map((target) => target.id),
                action,
                ...defined({ dryRun: args.dryRun }),
              }),
            },
      )
    }

    const found = new Map<string, Result>(
      [...missing].map((key) => [key, { key, status: 'skipped', reason: 'not_found' }]),
    )
    for (const plan of plans) {
      if ('skip' in plan) {
        for (const { key } of plan.targets) {
          found.set(key, { key, status: 'skipped', reason: plan.skip })
        }
        continue
      }
      const outcomes = new Map(
        (await kit.bulk.run(principal, plan.projectId, plan.body)).results.map((outcome) => [
          outcome.id,
          outcome,
        ]),
      )
      for (const { key, id } of plan.targets) {
        const outcome = outcomes.get(id)
        found.set(
          key,
          outcome === undefined
            ? { key, status: 'failed', reason: 'error' }
            : { key, status: outcome.status, reason: outcome.reason },
        )
      }
    }

    const results = keys.flatMap((key) => found.get(key) ?? [])
    const count = (status: Status): number =>
      results.filter((item) => item.status === status).length
    const summary = { done: count('done'), skipped: count('skipped'), failed: count('failed') }
    const lines = results
      .filter((item) => item.status !== 'done')
      .map((item) => `- ${item.key} ${item.status}: ${item.reason ?? 'unknown'}`)

    return {
      text: [
        `Bulk ${change} on ${String(keys.length)} ticket(s)${dryRun ? ', dry run' : ''}: ${String(summary.done)} done, ${String(summary.skipped)} skipped, ${String(summary.failed)} failed.`,
        ...lines,
      ].join('\n'),
      data: { dryRun, summary, results },
    }
  },
})

export const ticketBulkTools = [bulkUpdateTickets]
