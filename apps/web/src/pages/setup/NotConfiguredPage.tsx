// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'

/**
 * Page de toute adresse tant que l'instance n'est pas installée : elle dit seulement qu'elle n'est pas prête. Ni lien ni
 * indication sur la façon d'atteindre l'installation.
 */
export const NotConfiguredPage = (): ReactElement => {
  const { t } = useTranslation('auth')

  return (
    <AuthLayout
      title={t('notConfigured.title')}
      lead={t('notConfigured.lead')}
      headline={t('notConfigured.side')}
    >
      <Box aria-hidden />
    </AuthLayout>
  )
}
