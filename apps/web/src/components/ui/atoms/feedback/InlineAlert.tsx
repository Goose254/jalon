// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Alert } from '@mantine/core'

// -- Imports internes --
import { DrawnCheck } from '@/components/ui/atoms/feedback/DrawnCheck'
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { InlineAlertProps, StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { IconName } from '@/components/ui/atoms/types/icon.types'

const TONE_ICON: Record<StatusTone, IconName> = {
  ok: 'check',
  warn: 'warn',
  danger: 'warn',
  info: 'info',
  neutral: 'info',
}

/** Message de statut dans le flux de la page. Seul le ton danger est annoncé comme alerte. */
export const InlineAlert = ({ tone, children }: InlineAlertProps): ReactElement => {
  return (
    <Alert
      data-tone={tone}
      role={tone === 'danger' ? 'alert' : 'status'}
      icon={tone === 'ok' ? <DrawnCheck /> : <Icon name={TONE_ICON[tone]} />}
      classNames={{
        root: classes['alert'],
        wrapper: classes['alertWrapper'],
        icon: classes['alertIcon'],
        body: classes['alertBody'],
        message: classes['alertMessage'],
      }}
    >
      {children}
    </Alert>
  )
}
