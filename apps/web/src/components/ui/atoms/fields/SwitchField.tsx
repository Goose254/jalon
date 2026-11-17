// -- Imports bibliothèques --
import { useId, type ChangeEvent, type ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/fields/SwitchField.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { SwitchFieldProps } from '@/components/ui/atoms/types/field.types'

/** Interrupteur : une case native au rôle `switch`, texte et précision à gauche, piste à droite ; l'état allumé porte une coche. */
export const SwitchField = ({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: SwitchFieldProps): ReactElement => {
  const labelId: string = useId()
  const hintId: string = useId()

  return (
    <label
      className={classes['switch']}
      data-disabled={disabled ? '' : undefined}
    >
      <span className={classes['text']}>
        <span id={labelId}>{label}</span>
        {hint !== undefined && (
          <span
            id={hintId}
            className={classes['hint']}
          >
            {hint}
          </span>
        )}
      </span>
      <span className={classes['control']}>
        <input
          className={classes['input']}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-labelledby={labelId}
          aria-describedby={hint === undefined ? undefined : hintId}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => onChange(event.target.checked)}
        />
        <span
          className={classes['track']}
          aria-hidden="true"
        >
          <span className={classes['thumb']}>
            <Icon name="check" />
          </span>
        </span>
      </span>
    </label>
  )
}
