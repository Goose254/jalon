// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import classes from '@/pages/spaces/import/Import.module.css'
import type { ImportStatus, MarkdownImportRowProps } from '@/pages/spaces/import/import.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { statusOf } from '@/services/api/error.utils'
import { formatFileSize } from '@/utils/file.utils'

const TONES: Record<ImportStatus, StatusTone> = {
  waiting: 'neutral',
  sending: 'info',
  done: 'ok',
  failed: 'danger',
}

/** Titre maximal d'une page, le même que côté serveur. */
const TITLE_MAX: number = 200

/**
 * Un fichier de l'import : son nom et sa taille, puis le titre modifiable de la page, le motif d'un refus décelé
 * avant l'envoi, ou l'issue de l'envoi.
 */
export const MarkdownImportRow = ({
  entry,
  editable,
  onRename,
  onRemove,
}: MarkdownImportRowProps): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <li className={classes['row']}>
      <Box className={classes['head']}>
        <span className={classes['fileName']}>{entry.fileName}</span>
        <span className={classes['size']}>{formatFileSize(entry.size)}</span>
        {entry.refusal === null && (
          <StatusBadge tone={TONES[entry.status]}>{t(`import.status.${entry.status}`)}</StatusBadge>
        )}
        {editable && (
          <DefaultButton
            size="sm"
            aria-label={t('import.removeOf', { name: entry.fileName })}
            onClick={onRemove}
          >
            {t('import.remove')}
          </DefaultButton>
        )}
      </Box>
      {entry.refusal !== null ? (
        <InlineAlert tone="warn">{t(`import.refusal.${entry.refusal}`)}</InlineAlert>
      ) : editable ? (
        <TextField
          label={t('import.pageTitle')}
          aria-label={t('import.pageTitleOf', { name: entry.fileName })}
          autoComplete="off"
          maxLength={TITLE_MAX}
          value={entry.title}
          error={entry.title.trim() === '' ? t('import.titleRequired') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onRename(event.currentTarget.value)
          }
        />
      ) : (
        <span className={classes['title']}>{entry.title}</span>
      )}
      {entry.error !== null &&
        (statusOf(entry.error) === 400 ? (
          <InlineAlert tone="danger">{t('import.invalid')}</InlineAlert>
        ) : (
          <SpaceError error={entry.error} />
        ))}
    </li>
  )
}
