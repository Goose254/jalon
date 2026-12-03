// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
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
import { useDocsLayoutStore } from '@/store/useDocsLayoutStore'
import type { DocsLayoutState } from '@/types/shell/docsLayout.types'

const SECTIONS: readonly string[] = ['comments', 'attachments', 'history', 'references']

/** Commentaires, pièces jointes, historique et références : un onglet chacun, le dernier ouvert est retenu. */
export const PageSections = ({
  space,
  page,
  access,
  onRestored,
}: PageSectionsProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const people = usePagePeople(space)
  const remembered: string = useDocsLayoutStore((state: DocsLayoutState): string => state.panelTab)
  const active: string = SECTIONS.includes(remembered) ? remembered : 'comments'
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
        onChange={(value: string): void => useDocsLayoutStore.getState().setPanelTab(value)}
      />
    </Box>
  )
}
