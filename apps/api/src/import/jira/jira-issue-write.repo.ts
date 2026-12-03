// -- Imports internes --
import type { ImportIssue } from './jira-types.js'
import { BATCH, chunks } from './jira-write-context.js'
import type { WriteContext, WrittenIssue } from './jira-write-context.js'
import { mapPriority } from './priorities.js'
import type { Prisma } from '../../database/generated/client.js'
import { planCustom } from '../../fields/custom-values.js'
import type { CustomFieldView, StoredCustom } from '../../fields/fields.types.js'
import { toDate } from '../../issues/issue-data.repo.js'
import { rankBetween } from '../../planning/rank/rank-key.js'
import { lastRank } from '../../planning/rank/rank.repo.js'

/**
 * Valeurs rangées d'un ticket : chaque valeur passe par le contrôle de l'écriture normale, qui la juge contre la
 * définition de son champ ; une valeur refusée est écartée et comptée.
 */
const storedValues = (
  issue: ImportIssue,
  typeId: string,
  ctx: WriteContext,
): { stored: StoredCustom; dropped: number } => {
  let stored: StoredCustom = {}
  let dropped = 0
  for (const [jiraId, value] of Object.entries(issue.custom)) {
    const field = ctx.fields.get(jiraId)
    if (field === undefined) {
      continue
    }
    const input =
      field.kind === 'select' || field.kind === 'multi_select' ? optionIds(field, value) : value
    const plan = planCustom({
      fields: [field],
      stored,
      input: { [field.key]: input },
      typeId,
      creating: false,
      typeChanged: false,
    })
    if (plan.kind === 'ok') {
      stored = plan.stored
    } else {
      dropped += 1
    }
  }

  return { stored, dropped }
}

const optionIds = (field: CustomFieldView, value: unknown): unknown => {
  const idOf = (label: unknown): string | undefined =>
    field.options.find((option) => option.label.toLowerCase() === String(label).toLowerCase())?.id

  return Array.isArray(value) ? value.map(idOf) : idOf(value)
}

const row = (
  entry: ImportIssue,
  ctx: WriteContext,
  parentId: string | null,
  stored: StoredCustom,
  rank: string,
): Prisma.IssueCreateManyInput => ({
  projectId: ctx.projectId,
  number: entry.number,
  typeId: ctx.workflow.types.get(entry.typeName) ?? '',
  statusId: ctx.workflow.statuses.get(entry.statusName) ?? '',
  priority: mapPriority(entry.priorityName).priority,
  title: entry.title,
  ...(entry.description === null
    ? {}
    : { description: entry.description as unknown as Prisma.InputJsonObject }),
  reporterId: entry.reporterId,
  assigneeId: entry.assigneeId,
  parentId,
  ...(entry.dueDate === null ? {} : { dueDate: toDate(entry.dueDate) }),
  custom: stored as Prisma.InputJsonObject,
  rank,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
})

/** Les étiquettes des tickets créés : une ligne par nom (première graphie), puis les liens ticket-étiquette. */
const writeLabels = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
  fresh: readonly WrittenIssue[],
): Promise<void> => {
  const names = new Map<string, string>()
  for (const { issue } of fresh) {
    for (const label of issue.labels) {
      names.set(label.toLowerCase(), names.get(label.toLowerCase()) ?? label)
    }
  }
  if (names.size === 0) {
    return
  }
  await tx.label.createMany({
    data: [...names.entries()].map(([nameKey, name]) => ({
      projectId: ctx.projectId,
      name,
      nameKey,
    })),
    skipDuplicates: true,
  })
  const labels = await tx.label.findMany({
    where: { projectId: ctx.projectId, nameKey: { in: [...names.keys()] } },
    select: { id: true, nameKey: true },
  })
  const idOf = new Map(labels.map((label) => [label.nameKey, label.id]))
  const links = fresh.flatMap(({ issue, id }) =>
    issue.labels
      .flatMap((label) => idOf.get(label.toLowerCase()) ?? [])
      .map((labelId) => ({ issueId: id, labelId })),
  )
  for (const batch of chunks(links, BATCH * 4)) {
    await tx.issueLabel.createMany({ data: batch, skipDuplicates: true })
  }
}

/**
 * Crée les tickets du plan qui n'existent pas encore, sous leur numéro d'origine et avec leurs dates : d'abord ceux
 * sans parent, puis leurs enfants, puis les enfants de ceux-ci (les sous-tâches), dont le parent a alors son identifiant. Rend tous les tickets du plan, créés ou déjà là.
 */
export const writeIssues = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
): Promise<{ written: WrittenIssue[]; dropped: number }> => {
  let dropped = 0
  const created: WrittenIssue[] = []
  const fresh = ctx.plan.issues
    .filter((entry) => entry.existingId === null)
    .map((entry) => entry.issue)
  const kept: WrittenIssue[] = ctx.plan.issues.flatMap((entry) =>
    entry.existingId === null ? [] : [{ issue: entry.issue, id: entry.existingId, fresh: false }],
  )
  for (const entry of kept) {
    ctx.idByKey.set(entry.issue.key, entry.id)
    ctx.idByJira.set(entry.issue.jiraId, entry.id)
    ctx.keyByJira.set(entry.issue.jiraId, entry.issue.key)
  }
  // Le rang de Jira donne l'ordre du backlog ; sans rang, après les autres, par numéro.
  const ranks = new Map<number, string>()
  let last = await lastRank(tx, ctx.projectId)
  const ordered = [...fresh].sort(
    (a, b) =>
      (a.rank === null ? 1 : 0) - (b.rank === null ? 1 : 0) ||
      (a.rank !== null && b.rank !== null ? (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0) : 0) ||
      a.number - b.number,
  )
  for (const issue of ordered) {
    last = rankBetween(last, null)
    ranks.set(issue.number, last)
  }
  // Un ticket s'écrit une fois son parent écrit : les epics, puis leurs enfants, puis les sous-tâches de ceux-ci.
  const freshKeys = new Set(fresh.map((issue) => issue.key))
  let pending = [...fresh]
  while (pending.length > 0) {
    const ready = pending.filter(
      (issue) =>
        issue.parentKey === null ||
        ctx.idByKey.has(issue.parentKey) ||
        !freshKeys.has(issue.parentKey),
    )
    const pass = ready.length > 0 ? ready : pending
    pending = pending.filter((issue) => !pass.includes(issue))
    for (const batch of chunks(pass, BATCH)) {
      const data = batch.map((issue) => {
        const typeId = ctx.workflow.types.get(issue.typeName) ?? ''
        const values = storedValues(issue, typeId, ctx)
        dropped += values.dropped

        return row(
          issue,
          ctx,
          issue.parentKey === null ? null : (ctx.idByKey.get(issue.parentKey) ?? null),
          values.stored,
          ranks.get(issue.number) ?? '',
        )
      })
      const rows = await tx.issue.createManyAndReturn({ data, select: { id: true, number: true } })
      const byNumber = new Map(rows.map((created) => [created.number, created.id]))
      for (const issue of batch) {
        const id = byNumber.get(issue.number) ?? ''
        ctx.idByKey.set(issue.key, id)
        ctx.idByJira.set(issue.jiraId, id)
        ctx.keyByJira.set(issue.jiraId, issue.key)
        created.push({ issue, id, fresh: true })
      }
    }
  }
  await writeLabels(tx, ctx, created)

  return { written: [...created, ...kept], dropped }
}
