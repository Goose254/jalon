import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { exportFileName } from '../../src/page-export/page-export.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearStoredFiles, pngBytes, upload } from '../support/content.js'
import {
  NOT_FOUND,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-export.example.test'
const KEY = 'PXP'

const text = (value: string, marks: object[] = []): object => ({
  type: 'text',
  text: value,
  ...(marks.length === 0 ? {} : { marks }),
})
const paragraph = (...inline: object[]): object => ({ type: 'paragraph', content: inline })
const cell = (type: 'tableHeader' | 'tableCell', value: string): object => ({
  type,
  content: [paragraph(text(value))],
})

describe('export Markdown', () => {
  let context: AccountsContext
  let owner: Person
  let reader: Person
  let outsider: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    reader = await person(context, `reader${SUFFIX}`)
    outsider = await person(context, `outsider${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, reader, 'space-viewer', spaceId)
  })

  afterAll(async () => {
    await clearStoredFiles()
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  const exportOf = (who: Person, page: string) =>
    send(context, who, 'get', `/api/pages/${page}/export.md`)

  it('sert la page en Markdown, en téléchargement, avec tous ses blocs', async () => {
    const page = await newPage(context, spaceId, 'Guide complet', null, owner)
    const linked = await newPage(context, spaceId, 'Page liée', null, owner)
    const hidden = await newPage(context, spaceId, 'Page secrète', null, owner)
    await restrict(context, owner, hidden, 'view', [user(owner)])
    const image = await upload(context, owner, `/api/pages/${page}/attachments`, {
      content: pngBytes(),
      filename: 'schema.png',
    })
    const content = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [text('Étapes')] },
        paragraph(
          text('gras', [{ type: 'bold' }]),
          text(' et '),
          text('lien', [{ type: 'link', attrs: { href: 'https://example.com/a' } }]),
        ),
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: true }, content: [paragraph(text('fait'))] },
          ],
        },
        { type: 'codeBlock', attrs: { language: 'sh' }, content: [text('make qa')] },
        { type: 'callout', attrs: { kind: 'warning' }, content: [paragraph(text('prudence'))] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [cell('tableHeader', 'Nom'), cell('tableHeader', 'Rôle')],
            },
            { type: 'tableRow', content: [cell('tableCell', 'Alice'), cell('tableCell', 'Lead')] },
          ],
        },
        { type: 'image', attrs: { attachmentId: image.body.id, alt: 'schéma' } },
        paragraph(
          text('voir '),
          { type: 'pageRef', attrs: { pageId: linked } },
          text(' '),
          { type: 'pageRef', attrs: { pageId: hidden } },
          text(' '),
          { type: 'issueRef', attrs: { key: 'ABC-12' } },
        ),
      ],
    }
    await send(context, owner, 'put', `/api/pages/${page}/content`, { content })

    const response = await exportOf(reader, page)

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/markdown')
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="guide-complet.md"; filename*=UTF-8''guide-complet.md`,
    )
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['cache-control']).toBe('private, no-store')
    const body = response.text
    expect(body.startsWith('# Guide complet\n\n## Étapes\n')).toBe(true)
    expect(body).toContain('**gras** et [lien](https://example.com/a)')
    expect(body).toContain('- [x] fait')
    expect(body).toContain('```sh\nmake qa\n```')
    expect(body).toContain('> **Attention**\n>\n> prudence')
    expect(body).toContain('| Nom | Rôle |\n| --- | --- |\n| Alice | Lead |')
    expect(body).toContain(`![schéma](/api/pages/${page}/attachments/${image.body.id}/content)`)
    expect(body).toContain('voir [Page liée] [page] ABC-12')
    expect(body).not.toContain('secrète')
  })

  it('le nom du fichier est sûr, quel que soit le titre', async () => {
    expect(exportFileName('../../etc/passwd')).toBe('etc-passwd.md')
    expect(exportFileName('Ça "va" bien : été 2026')).toBe('ca-va-bien-ete-2026.md')
    expect(exportFileName('日本語')).toBe('page.md')
    expect(exportFileName('a'.repeat(300))).toBe(`${'a'.repeat(80)}.md`)
    const page = await newPage(context, spaceId, 'x"; filename="evil.sh', null, owner)

    const response = await exportOf(reader, page)

    expect(response.headers['content-disposition']).toContain('filename="x-filename-evil-sh.md"')
  })

  it('suit les droits : 404 pour une page cachée, inconnue ou archivée', async () => {
    const page = await newPage(context, spaceId, 'Privée', null, owner)
    await restrict(context, owner, page, 'view', [user(owner)])
    const archived = await newPage(context, spaceId, 'Archivée', null, owner)
    await send(context, owner, 'post', `/api/pages/${archived}/archive`, {})

    const responses = [
      await exportOf(reader, page),
      await exportOf(outsider, page),
      await exportOf(owner, archived),
    ]

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404])
    expect(responses[0]?.body).toEqual(NOT_FOUND)
  })
})
