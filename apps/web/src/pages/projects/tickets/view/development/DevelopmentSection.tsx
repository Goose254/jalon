// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { BranchesList } from '@/pages/projects/tickets/view/development/BranchesList'
import { CommitsList } from '@/pages/projects/tickets/view/development/CommitsList'
import classes from '@/pages/projects/tickets/view/development/Development.module.css'
import { DevelopmentActions } from '@/pages/projects/tickets/view/development/DevelopmentActions'
import { MergeRequestsList } from '@/pages/projects/tickets/view/development/MergeRequestsList'
import { ReleasesList } from '@/pages/projects/tickets/view/development/ReleasesList'
import type { DevelopmentSectionProps } from '@/pages/projects/tickets/view/development/development.types'
import { isDevelopmentEmpty } from '@/pages/projects/tickets/view/development/development.utils'

/**
 * Développement : ce que GitLab sait du ticket (demandes de fusion, branches, commits, releases) et, pour qui peut
 * modifier le ticket, de quoi créer une branche ou une demande de fusion. Rien n'est lié tant qu'aucune branche,
 * aucun commit ni aucune demande de fusion ne cite la clé du ticket.
 */
export const DevelopmentSection = ({
  context,
  development,
}: DevelopmentSectionProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <Box className={classes['panel']}>
      <DevelopmentActions
        context={context}
        development={development}
      />
      {isDevelopmentEmpty(development) ? (
        <p className={classes['empty']}>
          <span className={classes['emptyTitle']}>{t('development.empty.title')}</span>
          <span>{t('development.empty.text', { key: context.issue.key })}</span>
        </p>
      ) : (
        <>
          {development.mergeRequests.length > 0 && (
            <MergeRequestsList mergeRequests={development.mergeRequests} />
          )}
          {development.branches.length > 0 && <BranchesList branches={development.branches} />}
          {development.commits.length > 0 && (
            <CommitsList
              commits={development.commits}
              total={development.commitCount}
            />
          )}
          {development.releases.length > 0 && <ReleasesList releases={development.releases} />}
        </>
      )}
    </Box>
  )
}
