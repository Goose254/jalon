// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { PermissionAreaGroupProps } from '@/pages/admin/roles/roles.types'
import { countSelected } from '@/pages/admin/roles/roles.utils'
import { usePermissionText } from '@/pages/admin/roles/usePermissionText'
import type { PermissionEntry } from '@/types/admin/authz.types'

/** Un domaine de permissions : un groupe nommé par sa légende, avec son compteur et une case par clé. */
export const PermissionAreaGroup = ({
  area,
  selected,
  readOnly,
  onToggle,
}: PermissionAreaGroupProps): ReactElement => {
  const { t } = useTranslation('admin')
  const text = usePermissionText()

  return (
    <fieldset className={classes['area']}>
      <legend className={classes['areaLegend']}>
        <span className={classes['areaName']}>{text.areaLabel(area.area)}</span>
        <span className={classes['areaCount']}>
          {t('roleEditor.areaCount', {
            selected: countSelected(area, selected),
            total: area.keys.length,
          })}
        </span>
      </legend>
      <ul className={classes['keys']}>
        {area.keys.map((entry: PermissionEntry): ReactElement => (
          <li key={entry.key}>
            <CheckField
              label={text.keyLabel(entry.key)}
              hint={text.keyDescription(entry.key)}
              checked={selected.has(entry.key)}
              disabled={readOnly}
              onChange={(checked: boolean): void => onToggle(entry.key, checked)}
            />
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
