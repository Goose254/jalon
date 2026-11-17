// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useUserDetailQuery } from '@/hooks/admin/useUsersQuery'
import { useSession } from '@/hooks/useSession'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { UserDetailBody } from '@/pages/admin/users/UserDetailBody'
import classes from '@/pages/admin/users/Users.module.css'
import { STATUS_TONE } from '@/pages/admin/users/users.constants'
import type { UserDetailPanelProps } from '@/pages/admin/users/users.types'
import type { AdminUser } from '@/types/admin/users.types'

/**
 * Panneau de détail d'un compte : la liste reste visible derrière. L'en-tête vient de la ligne ouverte
 * puis du détail dès qu'il est chargé, pour suivre un changement de statut ou de rôle.
 */
export const UserDetailPanel = ({ user, onClose }: UserDetailPanelProps): ReactElement => {
  const { t } = useTranslation('admin')
  const detail = useUserDetailQuery(user?.id ?? null)
  const currentUserId: string | undefined = useSession().data?.id
  const shown: AdminUser | null = detail.data?.user ?? user

  return (
    <SidePanel
      opened={user !== null}
      onClose={onClose}
      title={t('detail.label')}
      header={
        shown && (
          <Box className={classes['headBody']}>
            <UserAvatar
              name={shown.displayName}
              size="lg"
            />
            <Box className={classes['headText']}>
              <SectionTitle level={2}>{shown.displayName}</SectionTitle>
              <Box className={classes['headMail']}>{shown.email}</Box>
              <Box className={classes['headBadges']}>
                <StatusBadge tone={STATUS_TONE[shown.status]}>
                  {t(`users.status.${shown.status}`)}
                </StatusBadge>
                {shown.isInstanceAdmin && (
                  <StatusBadge tone="outline">{t('users.admin')}</StatusBadge>
                )}
              </Box>
            </Box>
          </Box>
        )
      }
    >
      {detail.isError ? (
        <AdminFailure
          error={detail.error}
          onRetry={(): void => void detail.refetch()}
        />
      ) : detail.data === undefined ? (
        <TableSkeleton rows={3} />
      ) : (
        <UserDetailBody
          key={detail.data.user.id}
          detail={detail.data}
          currentUserId={currentUserId}
        />
      )}
    </SidePanel>
  )
}
