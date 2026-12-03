// -- Imports bibliothèques --
import { referencedIssueKeys, referencedPageIds } from '@jalon/editor'
import type { Document, PageDocument } from '@jalon/editor'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { Prisma } from '../database/generated/client.js'

type Source = { kind: 'page' | 'issue'; id: string }

/** Les tickets désignés par ces clés, y compris par l'ancienne clé d'un ticket déplacé. */
const issuesByKey = (
  tx: Prisma.TransactionClient,
  parsed: readonly { projectKey: string; number: number }[],
): Promise<{ id: string }[]> => {
  const pairs = Prisma.join(
    parsed.map((key) => Prisma.sql`(${key.projectKey}, ${key.number}::int)`),
  )

  return tx.$queryRaw<{ id: string }[]>`
    SELECT i."id" FROM "issue" i JOIN "project" p ON p."id" = i."project_id"
    WHERE (p."key", i."number") IN (${pairs})
    UNION
    SELECT r."issue_id" FROM "issue_redirect" r JOIN "project" op ON op."id" = r."old_project_id"
    WHERE (op."key", r."old_number") IN (${pairs})`
}

/** Les cibles d'un contenu : les tickets cités par leur clé, résolus en identifiants, et les pages qui existent. */
const targetsOf = async (
  tx: Prisma.TransactionClient,
  documents: readonly (PageDocument | Document)[],
): Promise<{ issues: string[]; pages: string[] }> => {
  const keys = new Set<string>()
  const pageIds = new Set<string>()
  for (const document of documents) {
    referencedIssueKeys(document).forEach((key) => keys.add(key))
    referencedPageIds(document as PageDocument).forEach((id) => pageIds.add(id))
  }
  const parsed = [...keys].flatMap((key) => {
    const result = parseIssueKey(key)

    return result === null ? [] : [result]
  })
  const issues = parsed.length === 0 ? [] : await issuesByKey(tx, parsed)
  const pages =
    pageIds.size === 0
      ? []
      : await tx.page.findMany({ where: { id: { in: [...pageIds] } }, select: { id: true } })

  return { issues: issues.map((row) => row.id), pages: pages.map((row) => row.id) }
}

/** Remplace les références de la source par exactement les cibles données. */
const replace = async (
  tx: Prisma.TransactionClient,
  source: Source,
  targets: { issues: string[]; pages: string[] },
): Promise<void> => {
  await tx.contentReference.deleteMany({
    where: { sourceKind: source.kind, sourceId: source.id },
  })
  const rows = [
    ...targets.issues.map((id) => ({ targetKind: 'issue' as const, targetId: id })),
    ...targets.pages
      .filter((id) => !(source.kind === 'page' && id === source.id))
      .map((id) => ({ targetKind: 'page' as const, targetId: id })),
  ]
  if (rows.length > 0) {
    await tx.contentReference.createMany({
      data: rows.map((row) => ({ sourceKind: source.kind, sourceId: source.id, ...row })),
      skipDuplicates: true,
    })
  }
}

/** Tient à jour ce que la page cite, depuis son document valide ; appelé dans la transaction qui l'enregistre. */
export const syncPageReferences = async (
  tx: Prisma.TransactionClient,
  pageId: string,
  document: PageDocument,
): Promise<void> => {
  await replace(tx, { kind: 'page', id: pageId }, await targetsOf(tx, [document]))
}

/** Tient à jour ce que le ticket cite : sa description et ses commentaires, tels qu'ils sont enregistrés. */
export const syncIssueReferences = async (
  tx: Prisma.TransactionClient,
  issueId: string,
): Promise<void> => {
  const issue = await tx.issue.findUnique({
    where: { id: issueId },
    select: { description: true, comments: { select: { body: true } } },
  })
  if (issue === null) {
    return
  }
  const documents = [issue.description, ...issue.comments.map((comment) => comment.body)].filter(
    (value): value is Prisma.JsonObject => value !== null,
  ) as unknown as Document[]
  await replace(tx, { kind: 'issue', id: issueId }, await targetsOf(tx, documents))
}
