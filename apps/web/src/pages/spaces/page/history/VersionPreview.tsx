// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { LazyPageContentView } from '@/components/ui/organisms/editor/page/LazyPageContentView'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useVersionQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import type { VersionPreviewProps } from '@/pages/spaces/page/history/history.types'
import { formatDateTime } from '@/utils/date.utils'

/** Aperçu d'une version dans un panneau latéral : son contenu rendu sans saisie, et de quoi la restaurer. */
export const VersionPreview = ({
  pageId,
  version,
  canEdit,
  onClose,
  onRestore,
}: VersionPreviewProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = useVersionQuery(pageId, version?.id ?? null)

  return (
    <SidePanel
      opened={version !== null}
      onClose={onClose}
      title={t('history.previewTitle', { number: version?.sequence ?? 0 })}
    >
      <Box className={classes['previewBody']}>
        {version !== null && (
          <p className={classes['faint']}>{formatDateTime(version.createdAt)}</p>
        )}
        {query.isError && <InlineAlert tone="danger">{t('history.previewFailed')}</InlineAlert>}
        {query.isPending && version !== null && (
          <LoadingState
            variant="section"
            label={t('history.previewLoading')}
          />
        )}
        {query.data !== undefined && (
          <LazyPageContentView
            pageId={pageId}
            content={query.data.content}
            label={t('history.previewTitle', { number: query.data.sequence })}
          />
        )}
        {canEdit && version !== null && (
          <PrimaryButton onClick={(): void => onRestore(version)}>
            {t('history.restore')}
          </PrimaryButton>
        )}
      </Box>
    </SidePanel>
  )
}
