// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/admin/audit/Audit.module.css'
import type { AuditTargetCellProps } from '@/pages/admin/audit/audit.types'
import { SHORT_ID_LENGTH } from '@/pages/admin/audit/auditAction.utils'

/** Cible d'un événement : son type en français et un identifiant abrégé ; vide si l'événement n'en a pas. */
export const AuditTargetCell = ({ event }: AuditTargetCellProps): ReactElement | null => {
  const { t, i18n } = useTranslation('admin')
  if (event.targetType === null) {
    return null
  }
  const key: string = `audit.target.${event.targetType}`
  const label: string = i18n.exists(key, { ns: 'admin' })
    ? t(key as 'audit.title')
    : event.targetType

  return (
    <span className={classes['target']}>
      {label}
      {event.targetId !== null && (
        <span className={classes['targetId']}>{event.targetId.slice(0, SHORT_ID_LENGTH)}</span>
      )}
    </span>
  )
}
