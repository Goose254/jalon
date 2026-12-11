// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import { useIssueFilters } from '@/hooks/issues/useIssueFilters'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { LazyMyTicketsCalendar } from '@/pages/tickets/mine/LazyMyTicketsCalendar'
import { MyTicketsList } from '@/pages/tickets/mine/MyTicketsList'
import type { MyView } from '@/pages/tickets/mine/mine.types'
import {
  CALENDAR_DISPLAY,
  defaultsOf,
  DISPLAY_PARAM,
  MY_VIEWS,
  VIEW_PARAM,
  viewOf,
} from '@/pages/tickets/mine/mine.utils'

/**
 * « Mes tickets » : les tickets de tous les projets lus, en trois vues rapides (assignés à moi, créés par moi,
 * que je suis), les tickets non terminés d'abord, ou en calendrier (les tickets assignés à moi). L'affichage, la vue,
 * les filtres et le tri vivent dans l'adresse.
 */
export const MyTicketsPage = (): ReactElement => {
  const { t } = useTranslation('tickets')
  const filters = useIssueFilters(defaultsOf)
  const projects = useProjectsQuery('all')
  const view: MyView = viewOf(filters.params)
  const calendar: boolean = filters.params.get(DISPLAY_PARAM) === CALENDAR_DISPLAY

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
      <SegmentedFilter
        label={t('mine.display.label')}
        value={calendar ? CALENDAR_DISPLAY : 'liste'}
        options={[
          { value: 'liste', label: t('mine.display.list') },
          { value: CALENDAR_DISPLAY, label: t('mine.display.calendar') },
        ]}
        onChange={(next: string): void =>
          // Chaque affichage a ses filtres : ceux de l'autre quittent l'adresse.
          filters.replace(
            {},
            { [DISPLAY_PARAM]: next === CALENDAR_DISPLAY ? next : null, [VIEW_PARAM]: null },
          )
        }
      />
      {calendar ? (
        <LazyMyTicketsCalendar />
      ) : (
        <>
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
      )}
    </>
  )
}
