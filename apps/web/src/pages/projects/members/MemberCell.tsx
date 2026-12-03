// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ApplicationBadge } from '@/components/ui/atoms/feedback/ApplicationBadge'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import type { MemberCellProps } from '@/pages/projects/members/members.types'
import classes from '@/pages/projects/shared/Projects.module.css'

/** Identité d'un membre : nom, adresse ou effectif, et les marques « groupe », « inactif » et « auto-accordé » en toutes lettres. */
export const MemberCell = ({ member }: MemberCellProps): ReactElement => {
  const { t } = useTranslation('projects')
  const isGroup: boolean = member.principalType === 'group'
  const isApplication: boolean = member.principalType === 'service_account'

  return (
    <Box className={classes['member']}>
      <UserAvatar
        person={{
          id: member.principalId,
          displayName: member.name,
          kind: isApplication ? 'service_account' : 'person',
          avatar: member.avatar,
        }}
      />
      <Box className={classes['who']}>
        <span className={classes['whoName']}>
          {member.name}
          {isGroup && <StatusBadge tone="outline">{t('members.table.group')}</StatusBadge>}
          {isApplication && <ApplicationBadge />}
          {!member.active && (
            <StatusBadge tone="neutral">{t('members.table.inactive')}</StatusBadge>
          )}
          {member.selfGranted && (
            <StatusBadge tone="warn">{t('members.table.selfGranted')}</StatusBadge>
          )}
        </span>
        {!isApplication && (
          <span className={classes['whoSub']}>
            {isGroup
              ? t('members.table.groupMembers', { count: member.memberCount ?? 0 })
              : member.email}
          </span>
        )}
        {!isApplication && !isGroup && member.jobTitle && (
          <span className={classes['whoSub']}>{member.jobTitle}</span>
        )}
        {!member.active && (
          <span className={classes['whoSub']}>{t('members.table.inactiveNote')}</span>
        )}
        {member.selfGranted && (
          <span className={classes['whoSub']}>{t('members.table.selfGrantedNote')}</span>
        )}
      </Box>
    </Box>
  )
}
