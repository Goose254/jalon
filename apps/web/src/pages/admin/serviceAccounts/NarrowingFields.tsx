// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { PermissionKey } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { PermissionMatrix } from '@/pages/admin/roles/PermissionMatrix'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { NarrowingFieldsProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { targetsOf, tokenAreas } from '@/pages/admin/serviceAccounts/tokenForm.utils'
import type { GrantScope, GrantTarget } from '@/types/integrations/serviceAccounts.types'

/** Ajoute ou retire une valeur d'un ensemble, sans toucher à l'ensemble reçu. */
const toggled = <Value,>(set: ReadonlySet<Value>, value: Value, on: boolean): Set<Value> => {
  const next: Set<Value> = new Set<Value>(set)
  if (on) {
    next.add(value)
  } else {
    next.delete(value)
  }

  return next
}

/**
 * Restriction facultative d'un jeton : un sous-ensemble de permissions du catalogue (clés de projet et d'espace) et
 * un sous-ensemble des projets et des espaces du compte. Une restriction n'ajoute jamais de droit.
 */
export const NarrowingFields = ({
  grants,
  draft,
  onChange,
  heldKeys,
}: NarrowingFieldsProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const targetList = (kind: GrantScope): ReactElement[] =>
    targetsOf(grants, kind).map((target: GrantTarget): ReactElement => {
      const chosen: ReadonlySet<string> = kind === 'project' ? draft.projects : draft.spaces

      return (
        <li key={`${kind}-${target.id}`}>
          <CheckField
            label={`${target.key} - ${target.name}`}
            hint={
              kind === 'project' ? t('tokens.dialog.projectKind') : t('tokens.dialog.spaceKind')
            }
            checked={chosen.has(target.id)}
            onChange={(checked: boolean): void =>
              onChange({
                ...draft,
                [kind === 'project' ? 'projects' : 'spaces']: toggled(chosen, target.id, checked),
              })
            }
          />
        </li>
      )
    })

  return (
    <Box className={classes['form']}>
      <fieldset className={classes['fieldset']}>
        <legend className={classes['legend']}>{t('tokens.dialog.narrowPermissions')}</legend>
        <CheckField
          label={t('tokens.dialog.limitPermissions')}
          hint={t('tokens.dialog.limitPermissionsHint')}
          checked={draft.limitPermissions}
          onChange={(checked: boolean): void => onChange({ ...draft, limitPermissions: checked })}
        />
        {draft.limitPermissions && (
          <PermissionMatrix
            areas={tokenAreas(heldKeys)}
            selected={draft.permissions}
            readOnly={false}
            onToggle={(key: string, checked: boolean): void =>
              onChange({
                ...draft,
                permissions: toggled(draft.permissions, key as PermissionKey, checked),
              })
            }
          />
        )}
      </fieldset>
      <fieldset className={classes['fieldset']}>
        <legend className={classes['legend']}>{t('tokens.dialog.narrowTargets')}</legend>
        <CheckField
          label={t('tokens.dialog.limitTargets')}
          hint={t('tokens.dialog.limitTargetsHint')}
          checked={draft.limitTargets}
          disabled={grants.length === 0}
          onChange={(checked: boolean): void => onChange({ ...draft, limitTargets: checked })}
        />
        {grants.length === 0 && <p className={classes['note']}>{t('tokens.dialog.noGrants')}</p>}
        {draft.limitTargets && (
          <ul className={classes['keys']}>
            {targetList('project')}
            {targetList('space')}
          </ul>
        )}
      </fieldset>
    </Box>
  )
}
