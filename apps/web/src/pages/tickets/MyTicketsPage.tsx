// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import { useIssueFilters } from '@/hooks/issues/useIssueFilters'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { MyTicketsList } from '@/pages/tickets/mine/MyTicketsList'
import type { MyView } from '@/pages/tickets/mine/mine.types'
import { defaultsOf, MY_VIEWS, VIEW_PARAM, viewOf } from '@/pages/tickets/mine/mine.utils'

/**
 * « Mes tickets » : les tickets de tous les projets lus, en trois vues rapides (assignés à moi, créés par moi,
 * que je suis), les tickets non terminés d'abord. La vue, les filtres et le tri vivent dans l'adresse.
 */
export const MyTicketsPage = (): ReactElement => {
  const { t } = useTranslation('tickets')
  const filters = useIssueFilters(defaultsOf)
  const projects = useProjectsQuery('all')
  const view: MyView = viewOf(filters.params)

  const items: CounterTabItem[] = MY_VIEWS.map(
    (value: Exclude<MyView, 'none'>): CounterTabItem => ({
      value,
      label: t(`mine.tabs.${value}`),
    }),
  )

  return (
    <>
      <PageHeader
        title={t('mine.title')}
        subtitle={t('mine.subtitle')}
      />
      <CounterTabs
        items={items}
        value={view}
        onChange={(next: string): void =>
          // Une vue pose son propre filtre : ceux de la vue précédente quittent l'adresse.
          filters.patch(
            { assignee: [], reporter: [], watching: false },
            { [VIEW_PARAM]: next === 'assigned' ? null : next },
          )
        }
      />
      <MyTicketsList
        view={view}
        filters={filters}
        projects={projects.data ?? []}
      />
    </>
  )
}
