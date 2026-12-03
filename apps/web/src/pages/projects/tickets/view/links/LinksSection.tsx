// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useLinksQuery } from '@/hooks/issues/useIssueQueries'
import { useRelatedMutations } from '@/hooks/issues/useRelatedMutations'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AddLinkForm } from '@/pages/projects/tickets/view/links/AddLinkForm'
import { LinkItem } from '@/pages/projects/tickets/view/links/LinkItem'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { IssueLink } from '@/types/issues/related.types'

/** Liens du ticket, dits dans le sens où on les lit d'ici, et leur ajout pour qui peut modifier le ticket. */
export const LinksSection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access } = context
  const query = useLinksQuery(project.id, issue.number)
  const mutations = useRelatedMutations(project.id, issue.number)

  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return (
      <LoadingState
        variant="section"
        label={t('links.loading')}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      {query.data.length === 0 ? (
        <p className={classes['empty']}>{t('links.none')}</p>
      ) : (
        <ul className={classes['linkList']}>
          {query.data.map((link: IssueLink): ReactElement => (
            <li key={link.id}>
              <LinkItem
                link={link}
                context={context}
                mutations={mutations}
              />
            </li>
          ))}
        </ul>
      )}
      {access.edit && (
        <AddLinkForm
          mutations={mutations}
          projectId={project.id}
        />
      )}
    </Box>
  )
}
