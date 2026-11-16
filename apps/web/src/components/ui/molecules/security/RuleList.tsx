// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/security/Security.module.css'
import type { RuleItem, RuleListProps } from '@/components/ui/molecules/types/security.types'

/** Liste de règles : chacune passe au vert avec une coche quand elle est remplie. */
export const RuleList = ({ items }: RuleListProps): ReactElement => {
  return (
    <ul className={classes['rules']}>
      {items.map((item: RuleItem): ReactElement => (
        <li
          key={item.label}
          className={classes['rule']}
          data-met={item.met}
        >
          <Icon name="check" />
          {item.label}
        </li>
      ))}
    </ul>
  )
}
