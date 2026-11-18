// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import { useDevelopmentQuery } from '@/hooks/gitlab/useDevelopment'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AttachmentsSection } from '@/pages/projects/tickets/view/attachments/AttachmentsSection'
import { CommentsSection } from '@/pages/projects/tickets/view/comments/CommentsSection'
import { DevelopmentSection } from '@/pages/projects/tickets/view/development/DevelopmentSection'
import { developmentCount } from '@/pages/projects/tickets/view/development/development.utils'
import { HistorySection } from '@/pages/projects/tickets/view/history/HistorySection'
import { LinksSection } from '@/pages/projects/tickets/view/links/LinksSection'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { Development } from '@/types/gitlab/gitlab.types'

const SECTIONS: readonly string[] = ['comments', 'attachments', 'links', 'development', 'history']

/**
 * Commentaires, pièces jointes, liens, développement et historique : un onglet chacun, l'onglet courant dans l'adresse.
 * Le développement n'apparaît que si le projet a un dépôt GitLab lié ; un refus de lecture le cache aussi.
 */
export const TicketTabs = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [search, setSearch] = useSearchParams()
  const { issue, project } = context
  const loaded: Development | undefined = useDevelopmentQuery(project.id, issue.number).data
  const development: Development | null =
    loaded !== undefined && loaded.links.length > 0 ? loaded : null
  const requested: string = search.get('tab') ?? ''
  const active: string =
    SECTIONS.includes(requested) && (requested !== 'development' || development !== null)
      ? requested
      : 'comments'

  const items: CounterTabItem[] = [
    {
      value: 'comments',
      label: t('tabs.comments', { count: issue.commentCount }),
      panel: <CommentsSection context={context} />,
    },
    {
      value: 'attachments',
      label: t('tabs.attachments', { count: issue.attachmentCount }),
      panel: <AttachmentsSection context={context} />,
    },
    {
      value: 'links',
      label: t('tabs.links', { count: issue.linkCount }),
      panel: <LinksSection context={context} />,
    },
    ...(development !== null
      ? [
          {
            value: 'development',
            label: t('tabs.development', { count: developmentCount(development) }),
            panel: (
              <DevelopmentSection
                context={context}
                development={development}
              />
            ),
          },
        ]
      : []),
    { value: 'history', label: t('tabs.history'), panel: <HistorySection context={context} /> },
  ]

  return (
    <Box className={classes['tabs']}>
      <CounterTabs
        items={items}
        value={active}
        onChange={(value: string): void =>
          setSearch(
            (current: URLSearchParams): URLSearchParams => {
              const next: URLSearchParams = new URLSearchParams(current)
              next.set('tab', value)

              return next
            },
            { replace: true },
          )
        }
      />
    </Box>
  )
}
