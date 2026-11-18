// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { usePermissions } from '@/hooks/usePermissions'
import classes from '@/pages/projects/shared/Projects.module.css'
import { ROUTES } from '@/router/constants'

/** Rappel, pour qui gère les comptes de service, qu'on ne les ajoute pas ici : leurs accords se gèrent dans l'administration. */
export const ServiceAccountHint = (): ReactElement | null => {
  const { t } = useTranslation()
  const { hasInstancePermission } = usePermissions()

  if (!hasInstancePermission('instance.service_accounts.manage')) {
    return null
  }

  return (
    <p className={classes['note']}>
      {t('ui.serviceAccountHint')}{' '}
      <Link to={ROUTES.adminServiceAccounts}>{t('ui.serviceAccountLink')}</Link>
    </p>
  )
}
