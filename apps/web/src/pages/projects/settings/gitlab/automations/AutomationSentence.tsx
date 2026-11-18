// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import type { AutomationSentenceProps } from '@/pages/projects/settings/gitlab/automations/automations.types'
import { CATEGORY_TONES } from '@/pages/projects/settings/workflow/workflow.constants'

/**
 * Une règle en une phrase : « Quand une merge request est fusionnée vers `main` sur le dépôt, passer le ticket à
 * Terminé. » La catégorie du statut visé et l'option « aussi depuis un statut terminé » suivent en ligne de précision.
 */
export const AutomationSentence = ({ automation }: AutomationSentenceProps): ReactElement => {
  const { t } = useTranslation(['gitlab', 'projectSettings'])
  const { targetBranchPattern, targetStatus } = automation

  return (
    <span className={classes['sentence']}>
      <span>
        {t('automations.sentence.when', { event: t(`automations.event.${automation.trigger}`) })}
        {targetBranchPattern !== null && (
          <>
            {t('automations.sentence.towards')}
            <code>{targetBranchPattern}</code>
          </>
        )}
        {t('automations.sentence.on')}
        <strong>{automation.link.repository}</strong>
        {t('automations.sentence.then')}
        <strong>{targetStatus.name}</strong>
        {t('automations.sentence.end')}
      </span>
      <span className={classes['ruleMeta']}>
        <StatusBadge tone={CATEGORY_TONES[targetStatus.category]}>
          {t(`projectSettings:workflow.categories.${targetStatus.category}`)}
        </StatusBadge>
        {automation.fromDone && <span>{t('automations.fromDoneNote')}</span>}
      </span>
    </span>
  )
}
