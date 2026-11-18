// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { PROJECT_SETTINGS, projectSettingsPath } from '@/router/constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Base de connaissances d'un projet : ses membres et ses réglages sont ceux du projet, avec le lien vers eux. */
export const KnowledgeBaseNote = ({ space }: { space: SpaceView }): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <EmptyState
      title={t('settings.knowledgeBase.title')}
      description={t('settings.knowledgeBase.text', { key: space.key })}
      actions={
        space.projectId === null ? undefined : (
          <Link
            className={projectClasses['link']}
            to={projectSettingsPath(space.projectId, PROJECT_SETTINGS.members)}
          >
            {t('settings.knowledgeBase.link')}
          </Link>
        )
      }
    />
  )
}
