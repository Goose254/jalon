// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/fields/Fields.module.css'
import type { CheckFieldProps } from '@/components/ui/atoms/types/field.types'

/** Case à cocher native avec son texte et une précision facultative : l'étiquette entière est cliquable. */
export const CheckField = ({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: CheckFieldProps): ReactElement => {
  return (
    <label className={classes['check']}>
      <input
        className={classes['checkInput']}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLInputElement>): void => onChange(event.target.checked)}
      />
      <span>
        {label}
        {hint !== undefined && <span className={classes['checkHint']}>{hint}</span>}
      </span>
    </label>
  )
}
