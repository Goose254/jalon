// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Popover } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { usePermissionText } from '@/pages/admin/roles/usePermissionText'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { NarrowingCellProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'

/** Restriction d'un jeton : « Toutes les permissions du compte », ou le nombre de permissions avec leur liste, et les projets et espaces visés. */
export const NarrowingCell = ({ token, names }: NarrowingCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const text = usePermissionText()
  const narrowing = token.narrowing
  const ids: string[] = [...(narrowing?.projects ?? []), ...(narrowing?.spaces ?? [])]

  if (narrowing === null || (narrowing.permissions === undefined && ids.length === 0)) {
    return <span className={classes['muted']}>{t('tokens.table.allPermissions')}</span>
  }

  return (
    <Box className={classes['narrowing']}>
      {narrowing.permissions === undefined ? (
        <span className={classes['muted']}>{t('tokens.table.allPermissions')}</span>
      ) : (
        <Popover
          position="bottom-start"
          withArrow
          transitionProps={{ duration: 0 }}
        >
          <Popover.Target>
            <DefaultButton size="sm">
              {t('tokens.table.permissionCount', { count: narrowing.permissions.length })}
            </DefaultButton>
          </Popover.Target>
          <Popover.Dropdown>
            <ul className={classes['list']}>
              {narrowing.permissions.map((key: string): ReactElement => (
                <li key={key}>{text.keyLabel(key)}</li>
              ))}
            </ul>
          </Popover.Dropdown>
        </Popover>
      )}
      {ids.length > 0 && (
        <span className={classes['muted']}>
          {t('tokens.table.limitedTo', {
            list: ids.map((id: string): string => names.get(id) ?? id).join(', '),
          })}
        </span>
      )}
    </Box>
  )
}
