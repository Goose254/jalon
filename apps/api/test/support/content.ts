import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { call } from './admin.js'
import type { Person } from './people.js'
import { TEST_ATTACHMENTS_PATH } from './test-env.js'

/** Un document riche d'un paragraphe de texte. */
export const textDoc = (text: string): object => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** Un document riche d'un paragraphe qui mentionne un compte. */
export const mentionDoc = (userId: string, label = 'Quelqu un'): object => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Voir ' },
        { type: 'mention', attrs: { userId, label } },
      ],
    },
  ],
})

/** En-tête d'un fichier PNG, suivi de `rest` : de quoi être reconnu comme une image PNG. */
export const pngBytes = (rest = 'corps'): Buffer =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(rest)])

type Upload = { content: Buffer; filename: string; contentType?: string }

/** Envoie un fichier en multipart ; `fields` ajoute des champs de formulaire, `second` un deuxième fichier. */
export const upload = (
  context: AccountsContext,
  who: Person,
  path: string,
  file: Upload,
  extra: { fields?: Record<string, string>; second?: Upload } = {},
): Promise<Response> => {
  let test = call(context, 'post', path, who.cookie)
  for (const [name, value] of Object.entries(extra.fields ?? {})) {
    test = test.field(name, value)
  }
  test = test.attach('file', file.content, {
    filename: file.filename,
    ...(file.contentType === undefined ? {} : { contentType: file.contentType }),
  })
  if (extra.second !== undefined) {
    test = test.attach('other', extra.second.content, { filename: extra.second.filename })
  }

  return Promise.resolve(test)
}

/** Les fichiers rangés sous le dossier des pièces jointes des tests, en chemins relatifs. */
export const storedFiles = async (): Promise<string[]> => {
  try {
    const entries = await readdir(TEST_ATTACHMENTS_PATH, { recursive: true, withFileTypes: true })

    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
  } catch {
    return []
  }
}

/** Efface le dossier des pièces jointes des tests. */
export const clearStoredFiles = (): Promise<void> =>
  rm(TEST_ATTACHMENTS_PATH, { recursive: true, force: true })
