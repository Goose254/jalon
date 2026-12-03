// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useVersionMutations } from '@/hooks/spaces/usePageMutations'
import { useVersionsQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import { LabelVersionDialog } from '@/pages/spaces/page/history/LabelVersionDialog'
import { RestoreVersionDialog } from '@/pages/spaces/page/history/RestoreVersionDialog'
import { SaveVersionDialog } from '@/pages/spaces/page/history/SaveVersionDialog'
import { VersionPreview } from '@/pages/spaces/page/history/VersionPreview'
import { VersionRow } from '@/pages/spaces/page/history/VersionRow'
import type { HistorySectionProps } from '@/pages/spaces/page/history/history.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import type { VersionPage, VersionSummary } from '@/types/spaces/spaces.types'

/** Historique : les versions de la plus récente à la plus ancienne, l'aperçu, le libellé, l'enregistrement et la restauration. */
export const HistorySection = ({ page, access, onRestored }: HistorySectionProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = useVersionsQuery(page.id)
  const mutations = useVersionMutations(page.id)
  const [previewing, setPreviewing] = useState<VersionSummary | null>(null)
  const [labelling, setLabelling] = useState<VersionSummary | null>(null)
  const [restoring, setRestoring] = useState<VersionSummary | null>(null)
  const [saving, setSaving] = useState<boolean>(false)

  if (query.isError) {
    return (
      <SpaceFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return (
      <LoadingState
        variant="section"
        label={t('history.loading')}
      />
    )
  }
  const versions: VersionSummary[] = query.data.pages.flatMap(
    (chunk: VersionPage): VersionSummary[] => chunk.versions,
  )

  return (
    <Box className={classes['stack']}>
      {access.edit && (
        <Box>
          <PrimaryButton
            size="sm"
            onClick={(): void => setSaving(true)}
          >
            {t('history.save.open')}
          </PrimaryButton>
        </Box>
      )}
      {versions.length === 0 ? (
        <p className={classes['note']}>{t('history.none')}</p>
      ) : (
        <ol className={classes['versionList']}>
          {versions.map((version: VersionSummary): ReactElement => (
            <li key={version.id}>
              <VersionRow
                version={version}
                canEdit={access.edit}
                onPreview={setPreviewing}
                onLabel={setLabelling}
                onRestore={setRestoring}
              />
            </li>
          ))}
        </ol>
      )}
      {query.hasNextPage && (
        <SecondaryButton
          loading={query.isFetchingNextPage}
          onClick={(): void => void query.fetchNextPage()}
        >
          {t('history.loadMore')}
        </SecondaryButton>
      )}
      <VersionPreview
        pageId={page.id}
        version={previewing}
        canEdit={access.edit}
        onClose={(): void => setPreviewing(null)}
        onRestore={(version: VersionSummary): void => {
          setPreviewing(null)
          setRestoring(version)
        }}
      />
      <SaveVersionDialog
        pageId={page.id}
        mutations={mutations}
        opened={saving}
        onClose={(): void => setSaving(false)}
      />
      <LabelVersionDialog
        version={labelling}
        mutations={mutations}
        onClose={(): void => setLabelling(null)}
      />
      <RestoreVersionDialog
        version={restoring}
        mutations={mutations}
        onClose={(): void => setRestoring(null)}
        onRestored={onRestored}
      />
    </Box>
  )
}
