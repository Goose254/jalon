// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRestorePage } from '@/hooks/spaces/usePageMutations'
import { useArchivedPagesQuery } from '@/hooks/spaces/usePageQueries'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { ArchivedPagesDialogProps } from '@/pages/spaces/tree/tree.types'
import type { ArchivedPage } from '@/types/spaces/spaces.types'
import { formatRelative } from '@/utils/date.utils'

/** Pages archivées de l'espace, pour qui peut les restaurer : chacune se restaure avec ses descendantes archivées en même temps. */
export const ArchivedPagesDialog = ({
  space,
  opened,
  onClose,
}: ArchivedPagesDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = useArchivedPagesQuery(space.id, opened)
  const restore = useRestorePage()
  const pages: ArchivedPage[] = query.data ?? []

  return (
    <ConfirmDialog
      opened={opened}
      title={t('tree.archived.title')}
      confirmLabel={t('tree.archived.close')}
      cancelLabel={t('tree.archived.close')}
      hideConfirm
      wide
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Box className={classes['dialogBody']}>
        {query.isError && <InlineAlert tone="danger">{t('tree.archived.failed')}</InlineAlert>}
        {query.isPending && (
          <LoadingState
            variant="section"
            label={t('tree.loading')}
          />
        )}
        {query.isSuccess && pages.length === 0 && (
          <p className={classes['note']}>{t('tree.archived.none')}</p>
        )}
        {pages.length > 0 && (
          <ul className={classes['plainList']}>
            {pages.map((page: ArchivedPage): ReactElement => (
              <li
                key={page.id}
                className={classes['archivedRow']}
              >
                <span className={classes['archivedTitle']}>{page.title}</span>
                <span className={classes['faint']}>{formatRelative(page.archivedAt)}</span>
                <Box className={classes['grow']} />
                <SecondaryButton
                  size="sm"
                  loading={restore.isPending && restore.variables === page.id}
                  onClick={(): void =>
                    restore.mutate(page.id, { onSuccess: (): void => onClose() })
                  }
                >
                  {t('tree.archived.restore')}
                </SecondaryButton>
              </li>
            ))}
          </ul>
        )}
        {restore.isError && <SpaceError error={restore.error} />}
      </Box>
    </ConfirmDialog>
  )
}
