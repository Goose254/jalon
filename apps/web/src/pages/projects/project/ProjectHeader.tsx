// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import type { ProjectHeaderProps } from '@/pages/projects/project/project.types'
import classes from '@/pages/projects/shared/Projects.module.css'

/** En-tête d'un projet : clé, catégorie et état d'archivage au-dessus du nom. */
export const ProjectHeader = ({ project }: ProjectHeaderProps): ReactElement => {
  const { t } = useTranslation('projects')

  return (
    <PageHeader
      title={project.name}
      eyebrow={
        <>
          <span className={classes['keyCell']}>{project.key}</span>
          {project.category !== null && <span>{project.category}</span>}
          {project.archivedAt !== null && (
            <StatusBadge tone="neutral">{t('header.archived')}</StatusBadge>
          )}
        </>
      }
    />
  )
}
