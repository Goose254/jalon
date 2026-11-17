// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AttachmentsSection } from '@/pages/projects/tickets/view/attachments/AttachmentsSection'
import { CommentsSection } from '@/pages/projects/tickets/view/comments/CommentsSection'
import { HistorySection } from '@/pages/projects/tickets/view/history/HistorySection'
import { LinksSection } from '@/pages/projects/tickets/view/links/LinksSection'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

const SECTIONS: readonly string[] = ['comments', 'attachments', 'links', 'history']

/** Commentaires, pièces jointes, liens et historique : un onglet chacun, l'onglet courant dans l'adresse. */
export const TicketTabs = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [search, setSearch] = useSearchParams()
  const requested: string = search.get('tab') ?? ''
  const active: string = SECTIONS.includes(requested) ? requested : 'comments'
  const { issue } = context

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
