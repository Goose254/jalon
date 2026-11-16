// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/auth/Auth.module.css'
import type { AuthDividerProps } from '@/components/ui/molecules/types/auth.types'

/** Filet à légende entre deux manières d'agir (GitLab ou adresse e-mail). */
export const AuthDivider = ({ compact = false, children }: AuthDividerProps): ReactElement => {
  return (
    <p
      className={
        compact ? `${classes['divider']} ${classes['dividerCompact']}` : classes['divider']
      }
    >
      {children}
    </p>
  )
}
