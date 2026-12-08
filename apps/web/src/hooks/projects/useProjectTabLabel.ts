// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PROJECT_TABS } from '@/router/constants'

/** Renvoie le libellé d'un onglet de la barre d'un projet : la barre et les préférences le nomment de la même façon. */
export const useProjectTabLabel = (): ((tab: string) => string) => {
  const { t } = useTranslation('projects')
  const { t: tPlanning } = useTranslation('planning')
  const { t: tReleases } = useTranslation('releases')
  const { t: tOverview } = useTranslation('overview')

  return (tab: string): string => {
    switch (tab) {
      case PROJECT_TABS.board:
        return tPlanning('tabs.board')
      case PROJECT_TABS.backlog:
        return tPlanning('tabs.backlog')
      case PROJECT_TABS.planning:
        return tReleases('tabs.planning')
      case PROJECT_TABS.documents:
        return t('tabs.documents')
      case PROJECT_TABS.reports:
        return tOverview('tabs.reports')
      case PROJECT_TABS.overview:
        return t('tabs.overview')
      case PROJECT_TABS.settings:
        return t('tabs.settings')
      default:
        return t('tabs.tickets')
    }
  }
}
