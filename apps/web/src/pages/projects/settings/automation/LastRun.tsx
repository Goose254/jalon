// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import type { LastRunProps } from '@/pages/projects/settings/automation/automation.types'
import { formatDateTime } from '@/utils/date.utils'

/** Dernière exécution d'une règle : son issue et sa date, ou « Jamais ». */
export const LastRun = ({ run }: LastRunProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  if (run === null) {
    return <span className={classes['when']}>{t('automation.lastRun.never')}</span>
  }

  return (
    <Box className={classes['lastRun']}>
      <StatusBadge tone={run.outcome === 'ok' ? 'ok' : 'danger'}>
        {t(`automation.lastRun.${run.outcome}`)}
      </StatusBadge>
      <span className={classes['when']}>
        {t('automation.lastRun.detail', { key: run.issueKey, when: formatDateTime(run.at) })}
      </span>
    </Box>
  )
}
