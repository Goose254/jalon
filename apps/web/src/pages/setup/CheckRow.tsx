// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import classes from '@/pages/setup/Setup.module.css'
import type { CheckRowProps } from '@/pages/setup/types'

const TONES: Record<CheckRowProps['check']['status'], StatusTone> = {
  ok: 'ok',
  warning: 'warn',
  failure: 'danger',
}

/** Un diagnostic : son nom, son état en pastille, puis une phrase qui dit quoi faire. */
export const CheckRow = ({ check, values }: CheckRowProps): ReactElement => {
  const { t } = useTranslation('settings')

  return (
    <li className={classes['check']}>
      <StatusBadge tone={TONES[check.status]}>
        {t(`setup.welcome.status.${check.status}`)}
      </StatusBadge>
      <p className={classes['checkLabel']}>{t(`setup.welcome.checks.${check.id}.label`)}</p>
      <p className={classes['checkText']}>
        {t(`setup.welcome.checks.${check.id}.${check.status}`, values)}
      </p>
    </li>
  )
}
