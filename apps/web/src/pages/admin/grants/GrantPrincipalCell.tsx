// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/admin/grants/Grants.module.css'
import type { GrantPrincipalCellProps } from '@/pages/admin/grants/grants.types'
import { PersonCell } from '@/pages/admin/shared/PersonCell'

/**
 * Détenteur d'un accord. Une personne montre son adresse (et « Désactivé » si son compte l'est) ; un groupe
 * montre sa mention « Groupe » et son effectif, parce que l'accord vaut pour chacun de ses membres.
 */
export const GrantPrincipalCell = ({ grant }: GrantPrincipalCellProps): ReactElement => {
  const { t } = useTranslation('admin')

  if (grant.principalType === 'user') {
    return (
      <Box className={classes['group']}>
        <PersonCell
          id={grant.principalId}
          avatar={grant.avatar}
          name={grant.name}
          email={grant.email ?? ''}
        />
        {!grant.active && <StatusBadge tone="neutral">{t('users.status.deactivated')}</StatusBadge>}
      </Box>
    )
  }

  return (
    <Box className={classes['group']}>
      <span
        className={classes['groupIcon']}
        aria-hidden="true"
      >
        <Icon name="users" />
      </span>
      <Box className={classes['who']}>
        <span className={classes['name']}>
          {grant.name}
          <StatusBadge tone="outline">{t('grants.group')}</StatusBadge>
        </span>
        <span className={classes['sub']}>
          {t('grants.groupMembers', { count: grant.memberCount ?? 0 })}
        </span>
      </Box>
    </Box>
  )
}
