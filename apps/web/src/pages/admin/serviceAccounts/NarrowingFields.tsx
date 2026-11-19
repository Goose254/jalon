// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { PermissionKey } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { PermissionMatrix } from '@/pages/admin/roles/PermissionMatrix'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { NarrowingFieldsProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { targetsOf, tokenAreas } from '@/pages/admin/serviceAccounts/tokenForm.utils'
import type {
  GrantScope,
  GrantTarget,
  ServiceAccountGrant,
} from '@/types/integrations/serviceAccounts.types'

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
  targetsMissing,
}: NarrowingFieldsProps): ReactElement => {
  const { t } = useTranslation('integrations')
  // Qui ne détient pas tout ce que porte le compte ne peut en déléguer que la part qu'il détient : la limite s'impose.
  const forced: boolean = grants.some((grant: ServiceAccountGrant): boolean => !grant.delegable)
  const offered: readonly ServiceAccountGrant[] = grants.filter(
    (grant: ServiceAccountGrant): boolean => grant.delegable,
  )

  const targetList = (kind: GrantScope): ReactElement[] =>
    targetsOf(offered, kind).map((target: GrantTarget): ReactElement => {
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
          checked={draft.limitTargets || forced}
          disabled={grants.length === 0 || forced}
          onChange={(checked: boolean): void => onChange({ ...draft, limitTargets: checked })}
        />
        {grants.length === 0 && <p className={classes['note']}>{t('tokens.dialog.noGrants')}</p>}
        {forced && <InlineAlert tone="warn">{t('tokens.dialog.notDelegable')}</InlineAlert>}
        {(draft.limitTargets || forced) && (
          <ul className={classes['keys']}>
            {targetList('project')}
            {targetList('space')}
          </ul>
        )}
        {(draft.limitTargets || forced) && (
          <p
            className={targetsMissing ? classes['note'] : classes['muted']}
            role={targetsMissing ? 'alert' : undefined}
          >
            {targetsMissing
              ? t('tokens.dialog.targetsMissing')
              : t('tokens.dialog.reach', {
                  projects: draft.projects.size,
                  spaces: draft.spaces.size,
                })}
          </p>
        )}
      </fieldset>
    </Box>
  )
}
