// -- Imports bibliothèques --
import { parsePageDocument, referencedPageIds, toMarkdown } from '@jalon/editor'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { PageService } from '../pages/page.service.js'
import { ReferenceService } from '../references/reference.service.js'

/** Le Markdown d'une page et le nom sûr du fichier qui le porte. */
export type MarkdownExport = { fileName: string; markdown: string }

/** Nom de fichier sûr tiré du titre : lettres et chiffres sans accent, séparés par des tirets. */
export const exportFileName = (title: string): string => {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')

  return `${slug === '' ? 'page' : slug}.md`
}

/** Export d'une page en Markdown : le titre, puis le contenu ; une référence ne montre un titre que s'il est lisible par l'appelant. */
@Injectable()
export class PageExportService {
  constructor(
    private readonly pages: PageService,
    private readonly references: ReferenceService,
  ) {}

  async export(caller: AuthzCaller, pageId: string): Promise<MarkdownExport> {
    const { title, markdown } = await this.body(caller, pageId)

    return {
      fileName: exportFileName(title),
      markdown: `# ${title.replace(/\s+/g, ' ').trim()}\n\n${markdown}`,
    }
  }

  /** Le titre et le contenu de la page en Markdown, sans le titre en tête du texte. */
  async body(caller: AuthzCaller, pageId: string): Promise<{ title: string; markdown: string }> {
    const page = await this.pages.requireDocument(pageId)
    const parsed = parsePageDocument(page.content)
    if (!parsed.ok) {
      throw conflict('content_flagged')
    }
    const readable = await this.references.resolve(caller, referencedPageIds(parsed.document), [])
    const titles = new Map(readable.map((item) => [item.id, item.title]))

    return {
      title: page.title,
      markdown: toMarkdown(parsed.document, {
        attachmentHref: (id) => `/api/pages/${pageId}/attachments/${id}/content`,
        pageTitle: (id) => titles.get(id) ?? null,
      }),
    }
  }
}
