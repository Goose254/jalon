// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import type { ProjectHeaderProps } from '@/pages/projects/project/project.types'
import classes from '@/pages/projects/shared/Projects.module.css'

/**
 * En-tête d'un projet : clé, catégorie et état d'archivage au-dessus du nom. Replié (`compact`), il se referme en
 * douceur et sort de l'arbre d'accessibilité : la clé et le nom passent à côté des onglets (voir `ProjectTabs`).
 */
export const ProjectHeader = ({ project, compact = false }: ProjectHeaderProps): ReactElement => {
  const { t } = useTranslation('projects')

  return (
    <Box
      className={classes['headCollapse']}
      data-compact={compact ? '' : undefined}
      inert={compact}
    >
      <Box className={classes['headInner']}>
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
      </Box>
    </Box>
  )
}
