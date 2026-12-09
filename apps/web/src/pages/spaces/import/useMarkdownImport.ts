// -- Imports bibliothèques --
import { useRef, useState } from 'react'

// -- Imports internes --
import { useCreatePage } from '@/hooks/spaces/usePageMutations'
import type {
  ImportEntry,
  ImportParent,
  ImportPhase,
  MarkdownImport,
} from '@/pages/spaces/import/import.types'
import { capEntries, readImportFile } from '@/pages/spaces/import/markdownImport.utils'
import type { PageView } from '@/types/spaces/spaces.types'

/**
 * Import de fichiers Markdown dans un espace : la liste des fichiers et leurs titres, puis l'envoi, un fichier après
 * l'autre, par la création de page ordinaire. Le serveur convertit le texte ; un refus n'arrête pas les suivants.
 */
export const useMarkdownImport = (spaceId: string, parent: ImportParent): MarkdownImport => {
  const create = useCreatePage(spaceId)
  const [entries, setEntries] = useState<ImportEntry[]>([])
  const [phase, setPhase] = useState<ImportPhase>('choosing')
  const counter = useRef<number>(0)

  const patch = (key: string, change: Partial<ImportEntry>): void =>
    setEntries((current: ImportEntry[]): ImportEntry[] =>
      current.map((entry: ImportEntry): ImportEntry =>
        entry.key === key ? { ...entry, ...change } : entry,
      ),
    )

  const add = async (files: readonly File[]): Promise<void> => {
    const read: ImportEntry[] = await Promise.all(
      files.map((file: File): Promise<ImportEntry> => {
        counter.current += 1

        return readImportFile(`file-${counter.current}`, file)
      }),
    )
    setEntries((current: ImportEntry[]): ImportEntry[] => [
      ...current,
      ...capEntries(current, read),
    ])
  }

  const run = async (): Promise<void> => {
    setPhase('running')
    for (const entry of entries.filter((one: ImportEntry): boolean => one.refusal === null)) {
      patch(entry.key, { status: 'sending', error: null })
      try {
        const page: PageView = await create.mutateAsync({
          title: entry.title.trim(),
          parentId: parent?.id ?? null,
          markdown: entry.markdown,
        })
        patch(entry.key, { status: 'done', pageId: page.id })
      } catch (error: unknown) {
        patch(entry.key, {
          status: 'failed',
          error: error instanceof Error ? error : new Error(String(error)),
        })
      }
    }
    setPhase('finished')
  }

  return {
    entries,
    phase,
    add,
    rename: (key: string, title: string): void => patch(key, { title }),
    remove: (key: string): void =>
      setEntries((current: ImportEntry[]): ImportEntry[] =>
        current.filter((entry: ImportEntry): boolean => entry.key !== key),
      ),
    run,
    reset: (): void => {
      setEntries([])
      setPhase('choosing')
      create.reset()
    },
  }
}
