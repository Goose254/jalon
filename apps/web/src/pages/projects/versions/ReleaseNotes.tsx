// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useVersionSummaryQuery } from '@/hooks/releases/useReleaseQueries'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { NotesGroup } from '@/pages/projects/versions/NotesGroup'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { CopyState, ReleaseNotesProps } from '@/pages/projects/versions/versions.types'
import { releaseNotesMarkdown } from '@/pages/projects/versions/versions.utils'
import type { SummaryGroup } from '@/types/releases/releases.types'

/** Notes de version : les tickets de la version par type, et un bouton qui copie la liste en Markdown. */
export const ReleaseNotes = ({ projectId, versionId }: ReleaseNotesProps): ReactElement => {
  const { t } = useTranslation('releases')
  const summary = useVersionSummaryQuery(projectId, versionId)
  const [copy, setCopy] = useState<CopyState>('idle')

  const copyNotes = async (): Promise<void> => {
    if (summary.data === undefined) {
      return
    }
    try {
      await navigator.clipboard.writeText(releaseNotesMarkdown(summary.data))
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }
  const groups: SummaryGroup[] = (summary.data?.groups ?? []).filter(
    (group: SummaryGroup): boolean => group.issues.length > 0,
  )

  return (
    <Card
      title={t('versions.notes.title')}
      headingLevel={3}
      action={
        <Box className={classes['notesHead']}>
          <span
            role="status"
            className="jl-sr-only"
          >
            {copy === 'copied' ? t('versions.notes.copied') : ''}
          </span>
          <DefaultButton
            size="sm"
            leftSection={<Icon name={copy === 'copied' ? 'check' : 'copy'} />}
            disabled={groups.length === 0}
            onClick={(): void => void copyNotes()}
          >
            {copy === 'copied' ? t('versions.notes.copied') : t('versions.notes.copy')}
          </DefaultButton>
        </Box>
      }
    >
      <Box className={projectClasses['cardBody']}>
        {copy === 'failed' && (
          <InlineAlert tone="warn">{t('versions.notes.copyFailed')}</InlineAlert>
        )}
        {summary.isError ? (
          <InlineAlert tone="danger">{t('errors.loadText')}</InlineAlert>
        ) : summary.data === undefined ? (
          <LoadingState
            variant="section"
            label={t('common.loading')}
          />
        ) : groups.length === 0 ? (
          <p className={classes['note']}>{t('versions.notes.empty')}</p>
        ) : (
          groups.map((group: SummaryGroup): ReactElement => (
            <NotesGroup
              key={group.type.id}
              projectId={projectId}
              group={group}
            />
          ))
        )}
      </Box>
    </Card>
  )
}
