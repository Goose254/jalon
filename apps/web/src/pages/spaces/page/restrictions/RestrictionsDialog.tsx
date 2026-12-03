// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRestrictionsQuery } from '@/hooks/spaces/usePageQueries'
import { useSpaceMembersQuery } from '@/hooks/spaces/useSpaceQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import { RestrictionSection } from '@/pages/spaces/page/restrictions/RestrictionSection'
import type { RestrictionsDialogProps } from '@/pages/spaces/page/restrictions/restrictions.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'

/**
 * Restrictions d'une page, pour voir et pour modifier. La liste est celle de la page elle-même ; celles qu'elle
 * hérite de ses ancêtres sont nommées avec un lien. Un administrateur de l'instance ne passe pas outre.
 */
export const RestrictionsDialog = ({
  space,
  page,
  opened,
  onClose,
  pagePath,
}: RestrictionsDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const restrictions = useRestrictionsQuery(page.id, opened)
  const members = useSpaceMembersQuery(space.id, opened)

  return (
    <ConfirmDialog
      opened={opened}
      title={t('restrictions.title')}
      confirmLabel={t('restrictions.close')}
      cancelLabel={t('restrictions.close')}
      hideConfirm
      wide
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Box className={classes['dialogBody']}>
        {restrictions.isError && (
          <SpaceFailure
            error={restrictions.error}
            onRetry={(): void => void restrictions.refetch()}
          />
        )}
        {restrictions.isPending && (
          <LoadingState
            variant="section"
            label={t('restrictions.loading')}
          />
        )}
        {restrictions.data !== undefined && (
          <>
            <RestrictionSection
              pageId={page.id}
              kind="view"
              side={restrictions.data.view}
              members={members.data ?? []}
              pagePath={pagePath}
            />
            <RestrictionSection
              pageId={page.id}
              kind="edit"
              side={restrictions.data.edit}
              members={members.data ?? []}
              pagePath={pagePath}
            />
          </>
        )}
      </Box>
    </ConfirmDialog>
  )
}
