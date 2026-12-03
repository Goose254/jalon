// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { NotificationPreferenceKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import classes from '@/pages/account/notifications/Notifications.module.css'
import type { NotificationKindRowProps } from '@/pages/account/notifications/types'

/** Un événement et ses deux interrupteurs : dans l'application, par courriel. Le nom de l'événement est la légende du groupe. */
export const NotificationKindRow = ({
  kind,
  inApp,
  email,
  onChange,
}: NotificationKindRowProps): ReactElement => {
  const { t } = useTranslation('account')
  const name = (value: NotificationPreferenceKind): string => t(`notifications.kinds.${value}`)

  return (
    <Box
      component="fieldset"
      className={classes['kind']}
    >
      <legend className={classes['legend']}>{name(kind)}</legend>
      <Box className={classes['channels']}>
        <SwitchField
          label={t('notifications.inApp')}
          checked={inApp}
          onChange={(checked: boolean): void => onChange({ inApp: checked })}
        />
        <SwitchField
          label={t('notifications.email')}
          checked={email}
          onChange={(checked: boolean): void => onChange({ email: checked })}
        />
      </Box>
    </Box>
  )
}
