/*
 * Les dossiers d'un espace Confluence. L'API v2 ne les liste pas : on les lit un par un, à partir de ce que les pages
 * disent de leur parent.
 */

// -- Imports internes --
import type { ConfluenceClient } from './confluence-client.js'
import type { ConfluenceFolder, ConfluenceSpace, PageSummary } from './confluence-schemas.js'
import type { Findings } from '../jira/findings.js'

/** Un nœud de l'arbre : une page, ou un dossier mis sous la forme d'une page sans version. */
export type TreeNode = PageSummary & { kind: 'page' | 'folder' }

/** Le dossier sous la forme d'un nœud de l'arbre. */
const folderNode = (folder: ConfluenceFolder): TreeNode => ({
  id: folder.id,
  kind: 'folder',
  title: folder.title,
  parentId: folder.parentId,
  parentType: folder.parentType,
  position: folder.position,
  authorId: folder.authorId,
  createdAt: folder.createdAt,
  version: null,
})

/**
 * Les dossiers de l'espace. L'API v2 n'a pas de liste des dossiers : on part de ceux que les pages nomment comme
 * parent, on remonte la chaîne des dossiers parents, et l'on descend par les enfants directs de chacun pour trouver
 * les sous-dossiers vides. Un dossier que le site ne rend pas, ou qui n'est pas courant ou pas de cet espace, n'est pas
 * lu : ses pages passent à la racine.
 */
export const readFolders = async (
  client: ConfluenceClient,
  space: ConfluenceSpace,
  pages: readonly PageSummary[],
  findings: Findings,
): Promise<TreeNode[]> => {
  const pending: string[] = [
    ...new Set(
      pages.flatMap((page) =>
        page.parentType === 'folder' && page.parentId !== null && page.parentId !== undefined
          ? [page.parentId]
          : [],
      ),
    ),
  ]
  const seen = new Set<string>(pending)
  const found: TreeNode[] = []
  for (let id = pending.shift(); id !== undefined; id = pending.shift()) {
    const folder = await client.folder(id)
    if (
      folder === null ||
      (folder.status !== null && folder.status !== undefined && folder.status !== 'current') ||
      (folder.spaceId !== null && folder.spaceId !== undefined && folder.spaceId !== space.id)
    ) {
      findings.add('folders that cannot be read or are not current, their pages placed at the root')
      continue
    }
    found.push(folderNode(folder))
    const next = [
      ...(folder.parentType === 'folder' && folder.parentId ? [folder.parentId] : []),
      ...(await client.folderChildren(id))
        .filter((child) => child.type === 'folder' && (child.status ?? 'current') === 'current')
        .map((child) => child.id),
    ]
    for (const other of next) {
      if (!seen.has(other)) {
        seen.add(other)
        pending.push(other)
      }
    }
  }

  return found
}
