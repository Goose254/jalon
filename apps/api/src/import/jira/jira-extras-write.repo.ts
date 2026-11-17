// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

import { mentionedUserIds } from '@jalon/editor'
import type { Document } from '@jalon/editor'

// -- Imports internes --
import { change } from './jira-change.repo.js'
import type { ChangeData } from './jira-change.repo.js'
import { linkRows } from './jira-link-write.repo.js'
import { recordRefs } from './jira-ref.repo.js'
import type { ChangeDraft } from './jira-types.js'
import { BATCH, chunks } from './jira-write-context.js'
import type { WriteContext, WrittenIssue } from './jira-write-context.js'
import { displayFileName } from '../../attachments/file-name.js'
import type { Prisma } from '../../database/generated/client.js'
import { indexComments, indexDescription } from '../../search/search-index.repo.js'

/** Un type, un statut ou un parent de l'historique ne porte que son nom dans Jira : l'identifiant Jalon y est ajouté. */
const resolveRef = (field: string, value: unknown, ctx: WriteContext): unknown => {
  if (typeof value !== 'object' || value === null || !('name' in value)) {
    return value
  }
  const named = value as { name: string; jiraId?: string | null }
  if (field === 'status' || field === 'type') {
    const ids = field === 'status' ? ctx.workflow.statuses : ctx.workflow.types

    return { id: ids.get(named.name) ?? null, name: named.name }
  }
  if (field === 'attachment') {
    return { id: null, name: named.name }
  }
  if (field === 'parent') {
    const id =
      named.jiraId === null || named.jiraId === undefined
        ? undefined
        : ctx.idByJira.get(named.jiraId)
    const key =
      named.jiraId === null || named.jiraId === undefined
        ? undefined
        : ctx.keyByJira.get(named.jiraId)

    return { id: id ?? null, name: key ?? named.name }
  }

  return value
}

const asRows = (id: string, draft: ChangeDraft, ctx: WriteContext): ChangeData =>
  change(
    id,
    draft.actorId,
    draft.at,
    draft.field,
    resolveRef(draft.field, draft.before, ctx),
    resolveRef(draft.field, draft.after, ctx),
  )

/** L'historique d'un ticket créé : sa ligne « created » (avec le premier statut connu), puis le journal de Jira. */
const historyRows = ({ issue, id }: WrittenIssue, ctx: WriteContext): ChangeData[] => {
  const firstStatus = issue.changes.find((draft) => draft.field === 'status')
  const initial =
    (firstStatus?.before as { name: string } | null | undefined)?.name ?? issue.statusName
  const type = resolveRef('type', { name: issue.typeName }, ctx)
  const status = resolveRef('status', { name: initial }, ctx)

  return [
    change(id, issue.reporterId, issue.createdAt, 'created', null, {
      title: issue.title,
      type,
      status,
      priority:
        ctx.plan.priorities.find((entry) => entry.jira === (issue.priorityName ?? '(none)'))
          ?.jalon ?? 'medium',
    }),
    ...issue.changes.map((draft) => asRows(id, draft, ctx)),
  ]
}

/** Les observateurs de chaque ticket : déclarant, responsable, observateurs de Jira, auteurs et personnes citées en commentaire. */
const watcherRows = (written: readonly WrittenIssue[]): Prisma.IssueWatcherCreateManyInput[] =>
  written.flatMap(({ issue, id, fresh }) => {
    const users = new Set<string>(
      [
        ...(fresh ? [issue.reporterId, issue.assigneeId, ...issue.watcherIds] : []),
        ...issue.comments.flatMap((comment) => [
          comment.authorId,
          ...mentionedUserIds(comment.body as Document),
        ]),
      ].flatMap((user) => user ?? []),
    )

    return [...users].map((userId) => ({ issueId: id, userId }))
  })

const commentRows = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
  written: readonly WrittenIssue[],
): Promise<number> => {
  const rows = written.flatMap(({ issue, id }) =>
    issue.comments.map((comment) => ({
      id: randomUUID(),
      jiraId: comment.jiraId,
      data: {
        issueId: id,
        authorId: comment.authorId,
        body: comment.body as unknown as Prisma.InputJsonObject,
        createdAt: comment.createdAt,
        editedAt: comment.editedAt,
      },
    })),
  )
  for (const batch of chunks(rows, BATCH)) {
    await tx.issueComment.createMany({
      data: batch.map((entry) => ({ id: entry.id, ...entry.data })),
    })
  }
  await recordRefs(
    tx,
    ctx.source,
    'comment',
    rows.map((entry) => ({ externalId: entry.jiraId, entityId: entry.id })),
  )

  return rows.length
}

const attachmentRows = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
  written: readonly WrittenIssue[],
): Promise<number> => {
  const files = written.flatMap(({ issue, id, fresh }) => {
    // Le journal de Jira d'un ticket neuf dit déjà quand le fichier a été ajouté : pas de seconde ligne.
    const logged = new Set(
      fresh
        ? issue.changes.flatMap((draft) =>
            draft.field === 'attachment' && draft.after !== null
              ? [(draft.after as { name: string }).name]
              : [],
          )
        : [],
    )

    return issue.attachments.flatMap((file) =>
      file.stored === undefined
        ? []
        : [{ file, issueId: id, stored: file.stored, logged: logged.has(file.fileName) }],
    )
  })
  if (files.length === 0) {
    return 0
  }
  await tx.issueAttachment.createMany({
    data: files.map(({ file, issueId, stored }) => ({
      issueId,
      uploaderId: file.uploaderId,
      fileName: displayFileName(file.fileName),
      contentType: stored.contentType,
      size: stored.size,
      sha256: stored.sha256,
      storageKey: stored.key,
      createdAt: file.createdAt,
    })),
  })
  const stored = await tx.issueAttachment.findMany({
    where: { storageKey: { in: files.map((entry) => entry.stored.key) } },
    select: { id: true, storageKey: true },
  })
  const idOf = new Map(stored.map((entry) => [entry.storageKey, entry.id]))
  await recordRefs(
    tx,
    ctx.source,
    'attachment',
    files.map((entry) => ({
      externalId: entry.file.jiraId,
      entityId: idOf.get(entry.stored.key) ?? '',
    })),
  )
  await tx.issueChange.createMany({
    data: files
      .filter((entry) => !entry.logged)
      .map((entry) =>
        change(entry.issueId, entry.file.uploaderId, entry.file.createdAt, 'attachment', null, {
          id: idOf.get(entry.stored.key),
          name: displayFileName(entry.file.fileName),
          size: entry.stored.size,
        }),
      ),
  })

  return files.length
}

/** Écrit autour des tickets : historique, observateurs, commentaires, pièces jointes, liens et texte recherchable. */
export const writeAround = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
  written: readonly WrittenIssue[],
): Promise<{
  comments: number
  attachments: number
  links: number
  pendingLinks: number
  changes: number
}> => {
  const fresh = written.filter((entry) => entry.fresh)
  const history = fresh.flatMap((entry) => historyRows(entry, ctx))
  for (const batch of chunks(history, BATCH * 2)) {
    await tx.issueChange.createMany({ data: batch })
  }
  for (const batch of chunks(watcherRows(written), BATCH * 4)) {
    await tx.issueWatcher.createMany({ data: batch, skipDuplicates: true })
  }
  const comments = await commentRows(tx, ctx, written)
  const attachments = await attachmentRows(tx, ctx, written)
  const links = await linkRows(tx, ctx, written)
  for (const entry of fresh) {
    await indexDescription(tx, ctx.projectId, entry.id, entry.issue.title, entry.issue.description)
  }
  for (const entry of written.filter((candidate) => candidate.issue.comments.length > 0)) {
    await indexComments(tx, entry.id)
  }

  return {
    comments,
    attachments,
    links: links.created,
    pendingLinks: links.pending,
    changes: history.length,
  }
}
