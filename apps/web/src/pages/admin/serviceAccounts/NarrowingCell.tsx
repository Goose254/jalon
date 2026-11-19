// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Popover } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { usePermissionText } from '@/pages/admin/roles/usePermissionText'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type {
  NarrowingCellProps,
  ReachPart,
} from '@/pages/admin/serviceAccounts/serviceAccounts.types'

/** Restriction d'un jeton : « Toutes les permissions du compte », ou le nombre de permissions avec leur liste, et les projets et espaces visés. */
export const NarrowingCell = ({ token, names }: NarrowingCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const text = usePermissionText()
  const narrowing = token.narrowing
  const projectIds: string[] = narrowing?.projects ?? []
  const spaceIds: string[] = narrowing?.spaces ?? []
  const targeted: boolean = narrowing?.projects !== undefined || narrowing?.spaces !== undefined
  const nameList = (ids: string[]): string =>
    ids.map((id: string): string => names.get(id) ?? id).join(', ')
  // Les deux listes forment une seule cible : celle qui manque est vide, et le dit.
  const parts: ReachPart[] = [
    {
      present: projectIds.length > 0,
      text:
        projectIds.length > 0
          ? t('tokens.table.projects', { count: projectIds.length, list: nameList(projectIds) })
          : t('tokens.table.noProjects'),
    },
    {
      present: spaceIds.length > 0,
      text:
        spaceIds.length > 0
          ? t('tokens.table.spaces', { count: spaceIds.length, list: nameList(spaceIds) })
          : t('tokens.table.noSpaces'),
    },
  ]
  const reach: string = [
    ...parts.filter((part: ReachPart): boolean => part.present),
    ...parts.filter((part: ReachPart): boolean => !part.present),
  ]
    .map((part: ReachPart): string => part.text)
    .join('; ')

  if (narrowing === null || (narrowing.permissions === undefined && !targeted)) {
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
      {targeted && (
        <span className={classes['muted']}>{t('tokens.table.limitedTo', { list: reach })}</span>
      )}
    </Box>
  )
}
