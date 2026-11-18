// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/spaces/page/Page.module.css'
import type { VersionRowProps } from '@/pages/spaces/page/history/history.types'
import type { PersonRef } from '@/types/spaces/spaces.types'
import { formatDateTime } from '@/utils/date.utils'

/** Une version : son numéro, son libellé, son origine en toutes lettres, l'auteur, les contributeurs et la date. */
export const VersionRow = ({
  version,
  canEdit,
  onPreview,
  onLabel,
  onRestore,
}: VersionRowProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const others: string = version.contributors
    .filter((person: PersonRef): boolean => person.id !== version.author?.id)
    .map((person: PersonRef): string => person.displayName)
    .join(', ')

  return (
    <article className={classes['version']}>
      <Box className={classes['versionHead']}>
        <strong>{t('history.number', { number: version.sequence })}</strong>
        {version.label !== null && <StatusBadge tone="info">{version.label}</StatusBadge>}
        <span className={classes['faint']}>{t(`history.origin.${version.origin}`)}</span>
        <Box className={classes['grow']} />
        <SecondaryButton
          size="sm"
          aria-label={t('history.previewLabel', { number: version.sequence })}
          onClick={(): void => onPreview(version)}
        >
          {t('history.preview')}
        </SecondaryButton>
        {canEdit && (
          <DefaultButton
            size="sm"
            aria-label={t('history.labelAction', { number: version.sequence })}
            onClick={(): void => onLabel(version)}
          >
            {t('history.label')}
          </DefaultButton>
        )}
        {canEdit && (
          <DefaultButton
            size="sm"
            aria-label={t('history.restoreLabel', { number: version.sequence })}
            onClick={(): void => onRestore(version)}
          >
            {t('history.restore')}
          </DefaultButton>
        )}
      </Box>
      <p className={classes['versionMeta']}>
        {[
          version.author === null
            ? t('history.unknownAuthor')
            : t('history.by', { name: version.author.displayName }),
          others === '' ? null : t('history.with', { names: others }),
          formatDateTime(version.createdAt),
        ]
          .filter((part: string | null): boolean => part !== null)
          .join(' - ')}
      </p>
    </article>
  )
}
