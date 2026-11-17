// -- Imports bibliothèques --
import { randomUUID } from 'node:crypto'

// -- Imports internes --
import { change } from './jira-change.repo.js'
import { recordRefs } from './jira-ref.repo.js'
import type { WriteContext, WrittenIssue } from './jira-write-context.js'
import type { Prisma } from '../../database/generated/client.js'
import { relationOf } from '../../links/link-view.js'

export const linkRows = async (
  tx: Prisma.TransactionClient,
  ctx: WriteContext,
  written: readonly WrittenIssue[],
): Promise<{ created: number; pending: number }> => {
  const known = new Map(ctx.idByKey)
  const resolve = async (key: string): Promise<string | null> => {
    if (known.has(key)) {
      return known.get(key) ?? null
    }
    const at = key.lastIndexOf('-')
    const found = await tx.issue.findFirst({
      where: { number: Number(key.slice(at + 1)), project: { key: key.slice(0, at) } },
      select: { id: true },
    })
    if (found !== null) {
      known.set(key, found.id)
    }

    return found?.id ?? null
  }
  const createdAt = new Map(written.map((entry) => [entry.id, entry.issue.createdAt.getTime()]))
  const links = [
    ...new Map(
      written.flatMap(({ issue }) => issue.links).map((link) => [link.jiraId, link]),
    ).values(),
  ]
  const rows: {
    id: string
    jiraId: string
    type: 'blocks' | 'relates' | 'duplicates'
    sourceId: string
    targetId: string
    targetKey: string
    at: Date
  }[] = []
  let pending = 0
  for (const link of links) {
    const [sourceId, targetId] = [await resolve(link.sourceKey), await resolve(link.targetKey)]
    if (sourceId === null || targetId === null) {
      pending += 1
      continue
    }
    const at = new Date(Math.max(createdAt.get(sourceId) ?? 0, createdAt.get(targetId) ?? 0))
    rows.push({
      id: randomUUID(),
      jiraId: link.jiraId,
      type: link.type,
      sourceId,
      targetId,
      targetKey: link.targetKey,
      at,
    })
  }
  await tx.issueLink.createMany({
    data: rows.map((row) => ({
      id: row.id,
      type: row.type,
      sourceId: row.sourceId,
      targetId: row.targetId,
      pairKey: [row.sourceId, row.targetId].sort().join(':'),
      createdAt: row.at,
    })),
    skipDuplicates: true,
  })
  const made = await tx.issueLink.findMany({
    where: { id: { in: rows.map((row) => row.id) } },
    select: { id: true },
  })
  const madeIds = new Set(made.map((entry) => entry.id))
  const kept = rows.filter((row) => madeIds.has(row.id))
  await recordRefs(
    tx,
    ctx.source,
    'link',
    kept.map((row) => ({ externalId: row.jiraId, entityId: row.id })),
  )
  // Le journal de Jira d'un ticket neuf dit déjà quand le lien a été posé : pas de seconde ligne.
  const logged = new Set(
    written.flatMap(({ issue, id, fresh }) =>
      fresh
        ? issue.changes.flatMap((draft) =>
            draft.field === 'link' && draft.after !== null
              ? [`${id}:${(draft.after as { name: string }).name}`]
              : [],
          )
        : [],
    ),
  )
  await tx.issueChange.createMany({
    data: kept
      .filter((row) => !logged.has(`${row.sourceId}:${row.targetKey}`))
      .map((row) =>
        change(row.sourceId, null, row.at, 'link', null, {
          id: row.targetId,
          name: row.targetKey,
          relation: relationOf(row.type, true),
        }),
      ),
  })

  return { created: kept.length, pending }
}
