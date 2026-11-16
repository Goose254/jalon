// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/auth/Auth.module.css'
import type { PasskeyWaitingProps } from '@/components/ui/molecules/types/auth.types'

/** Attente de la clé d'accès : le navigateur affiche sa propre invite, cette page indique de la suivre. */
export const PasskeyWaiting = ({ title, text }: PasskeyWaitingProps): ReactElement => {
  return (
    <Box
      className={classes['waiting']}
      role="status"
    >
      <Box className={classes['ring']}>
        <Icon name="key" />
      </Box>
      <b>{title}</b>
      <span className={classes['waitingText']}>{text}</span>
    </Box>
  )
}
