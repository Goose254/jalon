// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/admin/audit/Audit.module.css'
import type { AuditActionCellProps } from '@/pages/admin/audit/audit.types'
import { actionTone, actionTranslationKey } from '@/pages/admin/audit/auditAction.utils'

/** Action en français, avec la clé brute dessous. Une clé inconnue s'affiche telle quelle, sans erreur. */
export const AuditActionCell = ({ action }: AuditActionCellProps): ReactElement => {
  const { t, i18n } = useTranslation('admin')
  const key: string = `audit.actions.${actionTranslationKey(action)}`
  const label: string = i18n.exists(key, { ns: 'admin' }) ? t(key as 'audit.title') : action

  return (
    <>
      <StatusBadge tone={actionTone(action)}>{label}</StatusBadge>
      <span className={classes['rawAction']}>{action}</span>
    </>
  )
}
