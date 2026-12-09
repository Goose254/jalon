// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { FileDropZone } from '@/components/ui/molecules/fields/FileDropZone'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/spaces/import/Import.module.css'
import { MarkdownImportRow } from '@/pages/spaces/import/MarkdownImportRow'
import type { ImportEntry, MarkdownImportDialogProps } from '@/pages/spaces/import/import.types'
import { IMPORT_ACCEPT } from '@/pages/spaces/import/markdownImport.utils'
import { useMarkdownImport } from '@/pages/spaces/import/useMarkdownImport'
import sharedClasses from '@/pages/spaces/shared/Spaces.module.css'

/**
 * Import de fichiers Markdown à la racine de l'espace ou sous une page : la liste des fichiers avec le titre que
 * prendra chaque page (modifiable) et les refus décelés avant l'envoi, puis l'envoi un par un, l'issue de chacun et
 * l'ouverture de la première page importée. La boîte ne se ferme pas pendant l'envoi.
 */
export const MarkdownImportDialog = ({
  space,
  parent,
  opened,
  onClose,
  onOpen,
}: MarkdownImportDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const flow = useMarkdownImport(space.id, parent)
  const ready: ImportEntry[] = flow.entries.filter(
    (entry: ImportEntry): boolean => entry.refusal === null,
  )
  const handled: number = ready.filter(
    (entry: ImportEntry): boolean => entry.status === 'done' || entry.status === 'failed',
  ).length
  const imported: ImportEntry[] = ready.filter(
    (entry: ImportEntry): boolean => entry.status === 'done',
  )
  const first: string | null = imported[0]?.pageId ?? null
  const choosing: boolean = flow.phase === 'choosing'
  const finished: boolean = flow.phase === 'finished'

  const close = (): void => {
    flow.reset()
    onClose()
  }

  const confirm = (): void => {
    if (choosing) {
      void flow.run()
    } else if (finished && first !== null) {
      close()
      onOpen(first)
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={
        parent === null ? t('import.titleRoot') : t('import.titleChild', { title: parent.title })
      }
      confirmLabel={choosing ? t('import.submit', { count: ready.length }) : t('import.open')}
      cancelLabel={finished ? t('import.close') : undefined}
      hideConfirm={finished && first === null}
      confirmDisabled={
        choosing &&
        (ready.length === 0 ||
          ready.some((entry: ImportEntry): boolean => entry.title.trim() === ''))
      }
      loading={flow.phase === 'running'}
      dismissible={flow.phase !== 'running'}
      onConfirm={confirm}
      onCancel={close}
    >
      <Box className={sharedClasses['dialogBody']}>
        {choosing && (
          <>
            <FileDropZone
              label={t('import.files')}
              hint={t('import.drop')}
              accept={IMPORT_ACCEPT}
              multiple
              onFiles={(files: File[]): void => void flow.add(files)}
            />
            <p className={sharedClasses['note']}>{t('import.rules')}</p>
          </>
        )}
        {!choosing && (
          <p
            className={classes['progress']}
            role="status"
          >
            {finished
              ? [
                  t('import.summary', { count: imported.length }),
                  ...(handled > imported.length
                    ? [t('import.failedCount', { count: handled - imported.length })]
                    : []),
                ].join(' ')
              : t('import.progress', { done: handled, total: ready.length })}
          </p>
        )}
        {flow.entries.length > 0 && (
          <ul
            className={classes['list']}
            aria-label={t('import.list')}
          >
            {flow.entries.map((entry: ImportEntry): ReactElement => (
              <MarkdownImportRow
                key={entry.key}
                entry={entry}
                editable={choosing}
                onRename={(title: string): void => flow.rename(entry.key, title)}
                onRemove={(): void => flow.remove(entry.key)}
              />
            ))}
          </ul>
        )}
      </Box>
    </ConfirmDialog>
  )
}
