// -- Imports internes --
import type { Prisma } from '../../database/generated/client.js'

export type RefKind =
  | 'project'
  | 'issue'
  | 'comment'
  | 'attachment'
  | 'link'
  | 'space'
  | 'page'
  | 'folder'
  | 'page-attachment'

/**
 * Inscrit ce que l'import vient de créer. Une ligne restée d'une entité supprimée depuis porte la même identité
 * externe : elle est remplacée, jamais conservée.
 */
export const recordRefs = async (
  tx: Prisma.TransactionClient,
  source: string,
  kind: RefKind,
  pairs: readonly { externalId: string; entityId: string }[],
): Promise<void> => {
  if (pairs.length === 0) {
    return
  }
  await tx.externalRef.deleteMany({
    where: { source, kind, externalId: { in: pairs.map((pair) => pair.externalId) } },
  })
  await tx.externalRef.createMany({
    data: pairs.map((pair) => ({
      source,
      kind,
      externalId: pair.externalId,
      entityId: pair.entityId,
    })),
  })
}
