/*
 * Le plan d'un espace : l'arbre des pages lu en entier (parents avant enfants, sœurs dans l'ordre de Confluence), les
 * restrictions, les pièces jointes retenues et, pour chaque page, ce que l'import en fera. Fermé par défaut : une
 * page restreinte dans Confluence n'est pas importée, ni son sous-arbre, sauf demande. Seules des lectures partent.
 */

// -- Imports internes --
import type { ConfluenceClient } from './confluence-client.js'
import { readFolders } from './confluence-folders.js'
import type { TreeNode } from './confluence-folders.js'
import type { PeopleDirectory } from './confluence-people.js'
import type { ConfluenceAttachment, ConfluenceSpace, PageSummary } from './confluence-schemas.js'
import type { ConfluenceStateRepo } from './confluence-state.repo.js'
import type {
  ImportedPageState,
  PageAction,
  PlannedAttachment,
  SpacePlan,
} from './confluence-types.js'
import { PAGE_ATTACHMENT_LIMIT } from './confluence-write.repo.js'
import { Findings } from '../jira/findings.js'

export type PlanRun = {
  client: ConfluenceClient
  state: ConfluenceStateRepo
  directory: PeopleDirectory
  source: string
  includeRestricted: boolean
  overwriteEdited: boolean
  attachmentMaxBytes: number
}

const date = (value: string | null | undefined): Date | null => {
  const parsed = value === null || value === undefined ? null : new Date(value)

  return parsed === null || Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Les sœurs dans l'ordre de Confluence : position, puis date de création, puis identifiant. */
const byOrder = (a: PageSummary, b: PageSummary): number =>
  (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) ||
  (date(a.createdAt)?.getTime() ?? 0) - (date(b.createdAt)?.getTime() ?? 0) ||
  a.id.localeCompare(b.id)

/** Les pages et les dossiers dans l'ordre de l'arbre, avec leur profondeur ; un parent qui n'est pas lu envoie à la racine. */
const treeOrder = (
  pages: readonly TreeNode[],
  findings: Findings,
): { page: TreeNode; depth: number; parentId: string | null }[] => {
  const ids = new Set(pages.map((page) => page.id))
  const children = new Map<string | null, TreeNode[]>()
  for (const page of pages) {
    const parent =
      page.parentId !== null && page.parentId !== undefined && ids.has(page.parentId)
        ? page.parentId
        : null
    if (parent === null && page.parentId !== null && page.parentId !== undefined) {
      findings.add(
        'pages and folders whose parent is not a page or folder that is read, placed at the root',
      )
    }
    children.set(parent, [...(children.get(parent) ?? []), page])
  }
  const ordered: { page: TreeNode; depth: number; parentId: string | null }[] = []
  const stack = [...(children.get(null) ?? [])]
    .sort(byOrder)
    .reverse()
    .map((page) => ({ page, depth: 0, parentId: null as string | null }))
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    ordered.push(next)
    const below = (children.get(next.page.id) ?? []).sort(byOrder).reverse()
    stack.push(...below.map((page) => ({ page, depth: next.depth + 1, parentId: next.page.id })))
  }
  if (ordered.length < pages.length) {
    findings.add(
      'pages and folders not reachable from the top of the tree, skipped',
      pages.length - ordered.length,
    )
  }

  return ordered
}

const action = (
  version: number,
  state: ImportedPageState | undefined,
  overwrite: boolean,
): PageAction => {
  if (state === undefined) {
    return 'create'
  }
  if (state.sourceVersion === null) {
    return 'update'
  }
  if (version <= state.sourceVersion) {
    return 'unchanged'
  }
  const edited = state.stampedAt === null || state.updatedAt.getTime() !== state.stampedAt.getTime()

  return edited && !overwrite ? 'edited' : 'update'
}

/** Les pièces jointes d'une page : celles qui ont un lien et tiennent dans la taille permise, sans dépasser le plafond de la page. */
const attachmentsOf = (
  listed: readonly ConfluenceAttachment[],
  imported: ReadonlySet<string>,
  run: PlanRun,
  findings: Findings,
): PlannedAttachment[] => {
  const kept: PlannedAttachment[] = []
  for (const file of listed) {
    if (file.downloadLink === null || file.downloadLink === undefined || file.downloadLink === '') {
      findings.add('attachments without a download link, skipped')
    } else if ((file.fileSize ?? 0) > run.attachmentMaxBytes) {
      findings.add('attachments over the size limit, skipped')
    } else if (kept.length >= PAGE_ATTACHMENT_LIMIT) {
      findings.add('attachments beyond the limit per page, skipped')
    } else {
      kept.push({
        id: file.id,
        fileName: file.title,
        downloadLink: file.downloadLink,
        size: file.fileSize ?? 0,
        mediaType: file.mediaType ?? '',
        createdAt: date(file.version?.createdAt ?? file.createdAt),
        authorId: file.version?.authorId ?? null,
        imported: imported.has(file.id),
      })
    }
  }

  return kept
}

/** Dresse le plan d'un espace : lit l'arbre, les restrictions, les pièces jointes et l'état déjà importé. */
export const planSpace = async (
  run: PlanRun,
  space: ConfluenceSpace,
  target: SpacePlan['target'],
  blockers: string[],
  print: (line: string) => void,
): Promise<SpacePlan> => {
  const findings = new Findings()
  const plan: SpacePlan = {
    space,
    target,
    blockers,
    pages: [],
    restricted: [],
    edited: [],
    maxDepth: 0,
    unsupported: {},
    findings,
    counts: { pagesRead: 0, foldersRead: 0, attachmentBytes: 0 },
  }
  if (blockers.length > 0) {
    return plan
  }
  const summaries: PageSummary[] = []
  for await (const batch of run.client.pages(space.id)) {
    summaries.push(...batch)
    print(`${space.key}: ${summaries.length} pages read`)
  }
  plan.counts.pagesRead = summaries.length
  const folders = await readFolders(run.client, space, summaries, findings)
  plan.counts.foldersRead = folders.length
  const nodes: TreeNode[] = [
    ...summaries.map((summary): TreeNode => ({ ...summary, kind: 'page' })),
    ...folders,
  ]
  const excluded = new Set<string>()
  for (const entry of treeOrder(nodes, findings)) {
    const kind = entry.page.kind
    if (entry.parentId !== null && excluded.has(entry.parentId)) {
      excluded.add(entry.page.id)
      findings.add('pages and folders skipped with a restricted page or folder above them')
      continue
    }
    const restriction = await run.client.restrictions(entry.page.id, kind)
    await run.directory.learn(restriction.accountIds)
    if (restriction.state !== 'open') {
      const mapped =
        restriction.state === 'restricted' &&
        restriction.groups === 0 &&
        restriction.accountIds.length > 0 &&
        restriction.accountIds.every((id) => run.directory.userOf(id) !== null)
      const imported = run.includeRestricted
      plan.restricted.push({ id: entry.page.id, kind, imported, mapped })
      if (!imported) {
        excluded.add(entry.page.id)
        findings.add(
          kind === 'folder'
            ? 'folders skipped, restricted in Confluence'
            : 'pages skipped, restricted in Confluence',
        )
        continue
      }
    }
    plan.pages.push({
      id: entry.page.id,
      kind,
      title: entry.page.title,
      parentId: entry.parentId,
      depth: entry.depth,
      versionNumber: entry.page.version?.number ?? 1,
      versionDate: date(entry.page.version?.createdAt),
      createdAt: date(entry.page.createdAt),
      authorId: entry.page.authorId ?? null,
      editorId: entry.page.version?.authorId ?? null,
      restriction,
      labels: [],
      attachments: [],
      action: 'create',
      importedVersion: null,
      jalonId: null,
    })
    plan.maxDepth = Math.max(plan.maxDepth, entry.depth)
  }
  await enrich(run, plan)

  return plan
}

/** Complète les pages retenues : état déjà importé, étiquettes, pièces jointes, personnes ; pour un dossier, s'il existe déjà. */
const enrich = async (run: PlanRun, plan: SpacePlan): Promise<void> => {
  const kept = plan.pages.filter((page) => page.kind === 'page')
  const states = await run.state.pageStates(
    run.source,
    kept.map((page) => page.id),
  )
  const folderStates = await run.state.pageStates(
    run.source,
    plan.pages.filter((page) => page.kind === 'folder').map((page) => page.id),
    'folder',
  )
  // Un dossier se crée une fois : un passage suivant ne le renomme pas, ne le déplace pas, ne le recrée pas.
  for (const folder of plan.pages.filter((page) => page.kind === 'folder')) {
    const known = folderStates.get(folder.id)
    folder.action = known === undefined ? 'create' : 'unchanged'
    folder.jalonId = known?.pageId ?? null
  }
  const listed = new Map<string, ConfluenceAttachment[]>()
  for (const page of kept) {
    listed.set(page.id, await run.client.attachments(page.id))
  }
  const imported = await run.state.importedAttachments(
    run.source,
    [...listed.values()].flat().map((file) => file.id),
  )
  for (const page of kept) {
    const state = states.get(page.id)
    page.action = action(page.versionNumber, state, run.overwriteEdited)
    page.jalonId = state?.pageId ?? null
    page.importedVersion = state?.sourceVersion ?? null
    if (
      state !== undefined &&
      state.sourceVersion !== null &&
      page.versionNumber > state.sourceVersion
    ) {
      const edited =
        state.stampedAt === null || state.updatedAt.getTime() !== state.stampedAt.getTime()
      if (edited) {
        plan.edited.push(page.id)
      }
    }
    page.attachments = attachmentsOf(listed.get(page.id) ?? [], imported, run, plan.findings)
    plan.counts.attachmentBytes += page.attachments
      .filter((file) => !file.imported)
      .reduce((sum, file) => sum + file.size, 0)
    page.labels = await run.client.labels(page.id)
    await run.directory.learn([
      page.authorId,
      page.editorId,
      ...page.attachments.map((file) => file.authorId),
    ])
  }
}
