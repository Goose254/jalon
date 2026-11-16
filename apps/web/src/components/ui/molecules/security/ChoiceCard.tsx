// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/security/Security.module.css'
import type { ChoiceCardProps } from '@/components/ui/molecules/types/security.types'

/** Donne le focus à l'élément quand il entre dans la page. */
const focusOnMount = (element: HTMLInputElement | null): void => element?.focus()

/** Carte de choix : un bouton radio natif habillé en carte, avec icône, titre et explication. */
export const ChoiceCard = ({
  name,
  value,
  checked,
  onChange,
  icon,
  title,
  description,
  autoFocus = false,
}: ChoiceCardProps): ReactElement => {
  return (
    <label className={classes['choice']}>
      <input
        className={classes['choiceInput']}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        ref={autoFocus ? focusOnMount : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void => onChange(event.target.value)}
      />
      <span className={classes['choiceIcon']}>
        <Icon name={icon} />
      </span>
      <span className={classes['choiceBody']}>
        <span className={classes['choiceTitle']}>{title}</span>
        <span className={classes['choiceText']}>{description}</span>
      </span>
    </label>
  )
}
