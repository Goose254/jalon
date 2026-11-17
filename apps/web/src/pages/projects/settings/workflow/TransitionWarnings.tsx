// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type {
  TransitionWarning,
  TransitionWarningsProps,
} from '@/pages/projects/settings/workflow/workflow.types'

/** Avertissements sur les règles : statut inatteignable, passage restreint rendu inutile par un passage ouvert. */
export const TransitionWarnings = ({ warnings }: TransitionWarningsProps): ReactElement | null => {
  const { t } = useTranslation('projectSettings')

  if (warnings.length === 0) {
    return null
  }

  return (
    <ul
      className={classes['warnList']}
      aria-label={t('workflow.transitions.warnings.label')}
    >
      {warnings.map((warning: TransitionWarning): ReactElement => (
        <li key={warning.kind === 'unreachable' ? warning.status.id : warning.transition.id}>
          <InlineAlert tone="warn">
            {warning.kind === 'unreachable'
              ? t('workflow.transitions.warnings.unreachable', { status: warning.status.name })
              : t('workflow.transitions.warnings.pointless', {
                  name: warning.transition.name,
                  status: warning.status.name,
                })}
          </InlineAlert>
        </li>
      ))}
    </ul>
  )
}
