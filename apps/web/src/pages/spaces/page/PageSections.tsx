// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import classes from '@/pages/spaces/page/Page.module.css'
import { AttachmentsSection } from '@/pages/spaces/page/attachments/AttachmentsSection'
import { CommentsSection } from '@/pages/spaces/page/comments/CommentsSection'
import { HistorySection } from '@/pages/spaces/page/history/HistorySection'
import type { PageSectionsProps } from '@/pages/spaces/page/page.types'
import { ReferencesSection } from '@/pages/spaces/page/references/ReferencesSection'
import { usePagePeople } from '@/pages/spaces/page/usePagePeople'

const SECTIONS: readonly string[] = ['comments', 'attachments', 'history', 'references']

/** Commentaires, pièces jointes, historique et références : un onglet chacun, l'onglet courant dans l'adresse. */
export const PageSections = ({
  space,
  page,
  access,
  onRestored,
}: PageSectionsProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const [search, setSearch] = useSearchParams()
  const people = usePagePeople(space)
  const requested: string = search.get('tab') ?? ''
  const active: string = SECTIONS.includes(requested) ? requested : 'comments'
  const shared = { page, access, people, projectId: space.projectId }

  const items: CounterTabItem[] = [
    { value: 'comments', label: t('sections.comments'), panel: <CommentsSection {...shared} /> },
    {
      value: 'attachments',
      label: t('sections.attachments'),
      panel: <AttachmentsSection {...shared} />,
    },
    {
      value: 'history',
      label: t('sections.history'),
      panel: (
        <HistorySection
          page={page}
          access={access}
          onRestored={onRestored}
        />
      ),
    },
    {
      value: 'references',
      label: t('sections.references'),
      panel: <ReferencesSection {...shared} />,
    },
  ]

  return (
    <Box className={classes['sections']}>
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
