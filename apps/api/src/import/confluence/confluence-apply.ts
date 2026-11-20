/*
 * L'écriture d'un espace en deux temps. D'abord la structure : l'espace, les lignes de pages (parents avant enfants,
 * sœurs dans l'ordre) et les pièces jointes rangées par le stockage. Ensuite les corps, une fois tous les identifiants
 * connus, pour que les liens entre pages se règlent : le contenu ne s'écrit que par la co-édition, jamais en table, et
 * l'écriture n'est pas une seule transaction. Un échec s'arrête sur la page en cause ; le passage suivant reprend.
 */

// -- Imports bibliothèques --
import { toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'

// -- Imports internes --
import type { ConfluenceClient } from './confluence-client.js'
import { convertBody } from './confluence-convert.js'
import type { ConvertEnv } from './confluence-convert.js'
import type { PlanRun } from './confluence-plan.js'
import type { PlannedPage, SpacePlan } from './confluence-types.js'
import type { ConfluenceWriteRepo } from './confluence-write.repo.js'
import { UploadTooLargeError } from '../../attachments/attachment-storage.js'
import type { AttachmentStorage } from '../../attachments/attachment-storage.js'
import { INLINE_TYPES } from '../../attachments/download.js'
import { displayFileName } from '../../attachments/file-name.js'
import { sniffType } from '../../attachments/sniff.js'
import type { PageContentWriter } from '../../collab/page-content-writer.js'
import type { PageVersionWriter } from '../../collab/page-version-writer.js'
import { Findings } from '../jira/findings.js'
import { JiraRequestError, safeMessage } from '../jira/jira-errors.js'

export type ApplyRun = PlanRun & {
  write: ConfluenceWriteRepo
  storage: AttachmentStorage
  contents: PageContentWriter
  versionWriter: PageVersionWriter
  convert: ConvertEnv
  /** Nombre de versions antérieures à garder par page. */
  versions: number
}

/** Ce que l'écriture d'un espace a fait. */
export type WriteStats = {
  spaceId: string
  spaceCreated: boolean
  pagesCreated: number
  foldersCreated: number
  pagesUpdated: number
  attachments: number
  versions: number
  failures: number
  firstFailure: string | null
}

const day = (value: Date | null): string => (value ?? new Date()).toISOString().slice(0, 10)

/** La date d'une version, ou `null`. */
const when = (value: string | null | undefined): Date | null => {
  const parsed = value === null || value === undefined ? null : new Date(value)

  return parsed === null || Number.isNaN(parsed.getTime()) ? null : parsed
}

/** L'espace, les lignes de pages et les pièces jointes ; rend l'identifiant de l'espace de Jalon. */
export const writeStructure = async (
  run: ApplyRun,
  plan: SpacePlan,
  existing: Parameters<ConfluenceWriteRepo['ensureSpace']>[3],
  stats: WriteStats,
): Promise<void> => {
  const space = await run.write.ensureSpace(run.source, plan.space.id, plan.target, existing)
  stats.spaceId = space.id
  stats.spaceCreated = space.created
  const jalonOf = new Map<string, string>()
  const lastChild = new Map<string | null, string>()
  for (const page of plan.pages) {
    let jalonId = page.jalonId
    if (jalonId === null) {
      jalonId = await run.write.createPage(run.source, space.id, {
        confluenceId: page.id,
        kind: page.kind,
        title: page.title,
        parentId: page.parentId === null ? null : (jalonOf.get(page.parentId) ?? null),
        authorId: page.authorId === null ? null : run.directory.userOf(page.authorId),
        createdAt: page.createdAt,
        after: lastChild.get(page.parentId) ?? null,
      })
      if (page.kind === 'folder') {
        stats.foldersCreated += 1
      } else {
        stats.pagesCreated += 1
      }
    } else if (page.kind === 'page' && page.action === 'update') {
      await run.write.rename(jalonId, page.title)
    }
    page.jalonId = jalonId
    jalonOf.set(page.id, jalonId)
    lastChild.set(page.parentId, jalonId)
    run.convert.index.setJalon(page.id, jalonId)
  }
  for (const page of plan.pages.filter((entry) => entry.kind === 'page')) {
    if (page.action !== 'edited') {
      await writeAttachments(run, plan, page, stats)
    }
  }
}

/** Télécharge les pièces jointes de la page pas encore importées et les range par le stockage. */
const writeAttachments = async (
  run: ApplyRun,
  plan: SpacePlan,
  page: PlannedPage,
  stats: WriteStats,
): Promise<void> => {
  for (const file of page.attachments.filter((entry) => !entry.imported)) {
    let key: string | null = null
    try {
      const stored = await run.storage.save(
        await run.client.attachment(file.downloadLink),
        run.attachmentMaxBytes,
      )
      key = stored.key
      const created = await run.write.createAttachment(run.source, page.jalonId as string, {
        confluenceId: file.id,
        uploaderId: file.authorId === null ? null : run.directory.userOf(file.authorId),
        fileName: displayFileName(file.fileName),
        contentType: sniffType(stored.head),
        size: stored.size,
        sha256: stored.sha256,
        storageKey: stored.key,
        createdAt: file.createdAt,
      })
      if (created === null) {
        await run.storage.remove(stored.key)
        plan.findings.add('attachments beyond the limit per page, skipped')
      } else {
        stats.attachments += 1
      }
    } catch (error) {
      if (key !== null) {
        await run.storage.remove(key)
      }
      if (error instanceof UploadTooLargeError) {
        plan.findings.add('attachments over the size limit, skipped')
      } else if (error instanceof JiraRequestError && [403, 404, 410].includes(error.status)) {
        plan.findings.add('attachments that Confluence no longer serves, skipped')
      } else {
        throw error
      }
    }
  }
}

const paragraphsOf = (document: PageDocument): PageDocument => ({
  type: 'doc',
  content: toPlainText(document)
    .split('\n')
    .map((line) =>
      line === ''
        ? { type: 'paragraph' as const }
        : { type: 'paragraph' as const, content: [{ type: 'text' as const, text: line }] },
    ),
})

/** Écrit le document par la co-édition ; refusé, il est écrit en texte seul. */
const applyDocument = async (
  run: ApplyRun,
  pageId: string,
  actor: string | null,
  document: PageDocument,
  plan: SpacePlan,
): Promise<void> => {
  try {
    await run.contents.applyContent(pageId, { userId: actor }, document, { silent: true })
  } catch {
    plan.findings.add('pages kept as plain text only, flagged')
    await run.contents.applyContent(pageId, { userId: actor }, paragraphsOf(document), {
      silent: true,
    })
  }
}

/** Les versions antérieures de la page, de la plus ancienne à la plus récente, comme versions de Jalon. */
const writeVersions = async (
  run: ApplyRun,
  plan: SpacePlan,
  page: PlannedPage,
  jalonId: string,
  current: number,
  images: (name: string) => string | null,
  stats: WriteStats,
): Promise<void> => {
  const listed = await run.client.versions(page.id, current + run.versions)
  const older = listed
    .filter((entry) => entry.number < current)
    .slice(0, run.versions)
    .filter((entry) => entry.number > (page.importedVersion ?? 0))
    .reverse()
  for (const entry of older) {
    const xml = entry.page?.body?.storage?.value
    if (xml === undefined) {
      plan.findings.add('earlier versions without a body, skipped')
      continue
    }
    const author =
      entry.authorId === null || entry.authorId === undefined
        ? null
        : run.directory.userOf(entry.authorId)
    const document = (
      await convertBody(run.convert, plan.space.key, xml, [], images, {
        tally: {},
        notes: new Findings(),
      })
    ).document
    await applyDocument(run, jalonId, author, document, plan)
    await snapshot(
      run,
      jalonId,
      `Confluence v${entry.number}, ${day(when(entry.createdAt))}`,
      author,
      stats,
    )
  }
}

const snapshot = async (
  run: ApplyRun,
  pageId: string,
  label: string,
  authorId: string | null,
  stats: WriteStats,
): Promise<void> => {
  const taken = await run.versionWriter.snapshot(pageId, { origin: 'manual', label, authorId })
  if (taken?.created === true) {
    stats.versions += 1
  }
}

/** Écrit le contenu d'une page, ses versions antérieures et ce que la source en dit (dates, éditeur, version). */
const writePage = async (
  run: ApplyRun,
  plan: SpacePlan,
  page: PlannedPage,
  stats: WriteStats,
): Promise<void> => {
  const jalonId = page.jalonId as string
  const images = await run.state.pageImages(jalonId, [...INLINE_TYPES])
  const imageNamed = (name: string): string | null => {
    const id = images.get(displayFileName(name))

    return id === undefined ? null : id
  }
  const fetched: Awaited<ReturnType<ConfluenceClient['page']>> = await run.client.page(page.id)
  const number = fetched.version?.number ?? page.versionNumber
  const editor = fetched.version?.authorId ?? page.editorId
  const actor = editor === null || editor === undefined ? null : run.directory.userOf(editor)
  if (run.versions > 0) {
    await writeVersions(run, plan, page, jalonId, number, imageNamed, stats)
  }
  const { document } = await convertBody(
    run.convert,
    plan.space.key,
    fetched.body?.storage?.value ?? '',
    page.labels,
    imageNamed,
    { tally: plan.unsupported, notes: plan.findings },
  )
  await applyDocument(run, jalonId, actor, document, plan)
  const at = when(fetched.version?.createdAt) ?? page.versionDate ?? new Date()
  if (run.versions > 0) {
    await snapshot(run, jalonId, `Confluence v${number}, ${day(at)}`, actor, stats)
  }
  await run.write.stamp(jalonId, {
    sourceVersion: number,
    at,
    createdAt: page.createdAt,
    editorId: actor,
  })
  stats.pagesUpdated += page.action === 'update' ? 1 : 0
}

/** Écrit les corps des pages à créer ou à mettre à jour ; une page qui échoue est comptée, les autres suivent. */
export const writeBodies = async (
  run: ApplyRun,
  plan: SpacePlan,
  stats: WriteStats,
): Promise<void> => {
  for (const page of plan.pages) {
    if (page.kind === 'folder' || page.action === 'unchanged' || page.action === 'edited') {
      continue
    }
    try {
      await writePage(run, plan, page, stats)
    } catch (error) {
      if (error instanceof JiraRequestError && error.status === 404) {
        plan.findings.add('pages that disappeared from Confluence during the import')
      } else {
        stats.failures += 1
        stats.firstFailure ??= safeMessage(error)
      }
    }
  }
}
