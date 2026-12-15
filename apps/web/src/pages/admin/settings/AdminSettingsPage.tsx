// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { SettingsView } from '@jalon/shared'
import { Box } from '@mantine/core'
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useSettingsMutations, useSettingsQuery } from '@/hooks/settings/useSettings'
import { EnvironmentSection } from '@/pages/admin/settings/EnvironmentSection'
import { GeneralSection } from '@/pages/admin/settings/GeneralSection'
import { InboundMailArea } from '@/pages/admin/settings/InboundMailArea'
import { MailSection } from '@/pages/admin/settings/MailSection'
import classes from '@/pages/admin/settings/Settings.module.css'
import { SsoSection } from '@/pages/admin/settings/SsoSection'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'

/**
 * Paramètres de l'instance : Général, Courriel, Courriel entrant et son journal, Connexion unique, puis l'environnement
 * en lecture seule.
 */
export const AdminSettingsPage = (): ReactElement => {
  const { t } = useTranslation('settings')
  const query: UseQueryResult<SettingsView, Error> = useSettingsQuery()
  const mutations = useSettingsMutations()
  const view: SettingsView | undefined = query.data

  return (
    <>
      <PageHeader
        title={t('page.title')}
        subtitle={t('page.subtitle')}
      />
      {query.isError && view === undefined && (
        <AdminFailure
          error={query.error}
          onRetry={(): void => void query.refetch()}
        />
      )}
      {view === undefined && !query.isError && <TableSkeleton rows={4} />}
      {view !== undefined && (
        <Box className={classes['stack']}>
          <GeneralSection
            key={`general-${JSON.stringify(view.general)}`}
            view={view.general}
            mutations={mutations}
          />
          <MailSection
            key={`mail-${JSON.stringify(view.mail)}`}
            view={view.mail}
            mutations={mutations}
          />
          <InboundMailArea />
          <SsoSection
            key={`sso-${JSON.stringify(view.sso)}`}
            view={view.sso}
            mutations={mutations}
          />
          <EnvironmentSection view={view.environment} />
        </Box>
      )}
    </>
  )
}
