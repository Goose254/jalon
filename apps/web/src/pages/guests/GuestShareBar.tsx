// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { useGuestShareMutations, useGuestShares } from '@/hooks/guests/useGuestShares'
import { GuestShareDialog } from '@/pages/guests/GuestShareDialog'
import classes from '@/pages/guests/GuestShares.module.css'
import type { GuestShareBarProps } from '@/pages/guests/types'

/**
 * Le bandeau « Visible par n invités », pour toute personne qui lit l'élément, et l'ouverture de « Partagé avec »
 * pour qui gère les invités. Sans partage et sans ce droit, rien n'apparaît.
 */
export const GuestShareBar = ({ target }: GuestShareBarProps): ReactElement | null => {
  const { t } = useTranslation('guests')
  const summary = useGuestShares(target)
  const mutations = useGuestShareMutations(target)
  const [open, setOpen] = useState<boolean>(false)
  const data = summary.data

  if (data === undefined || (data.liveCount === 0 && !data.canManage)) {
    return null
  }

  return (
    <Box className={classes['bar']}>
      {data.liveCount > 0 && (
        <StatusBadge tone="warn">{t('share.banner', { count: data.liveCount })}</StatusBadge>
      )}
      {data.canManage && (
        <DefaultButton
          size="sm"
          onClick={(): void => setOpen(true)}
        >
          {t('share.manage')}
        </DefaultButton>
      )}
      {open && (
        <GuestShareDialog
          target={target}
          summary={data}
          mutations={mutations}
          onClose={(): void => setOpen(false)}
        />
      )}
    </Box>
  )
}
