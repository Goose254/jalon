// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/pages/admin/shared/Admin.module.css'
import type { PersonCellProps } from '@/pages/admin/shared/shared.types'

/** Cellule d'identité : avatar, nom (avec la pastille d'administrateur) et adresse dessous. */
export const PersonCell = ({
  id,
  name,
  email,
  avatar,
  isAdmin = false,
}: PersonCellProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <Box className={classes['person']}>
      <UserAvatar person={{ id, displayName: name, avatar }} />
      <Box className={classes['who']}>
        <span className={classes['name']}>
          {name}
          {isAdmin && <StatusBadge tone="outline">{t('users.admin')}</StatusBadge>}
        </span>
        <span className={classes['mail']}>{email}</span>
      </Box>
    </Box>
  )
}
