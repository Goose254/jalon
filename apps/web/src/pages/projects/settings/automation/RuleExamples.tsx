// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import { ruleExamples } from '@/pages/projects/settings/automation/automation.examples'
import type {
  RuleExample,
  RuleExamplesProps,
} from '@/pages/projects/settings/automation/automation.types'

/** Aucune règle : l'état vide, puis des exemples qui ouvrent le formulaire pré-rempli. */
export const RuleExamples = ({ statuses, onPick }: RuleExamplesProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const examples: RuleExample[] = ruleExamples(
    {
      closeParent: t('automation.examples.closeParent'),
      assignLead: t('automation.examples.assignLead'),
      warnDue: t('automation.examples.warnDue'),
    },
    statuses,
  )

  return (
    <Box>
      <EmptyState
        title={t('automation.empty.title')}
        description={t('automation.empty.text')}
      />
      <Box className={classes['examples']}>
        <p className={classes['examplesTitle']}>{t('automation.empty.examples')}</p>
        {examples.map((example: RuleExample): ReactElement => (
          <DefaultButton
            key={example.key}
            size="sm"
            className={classes['exampleButton']}
            onClick={(): void => onPick(example.draft)}
          >
            {example.draft.name}
          </DefaultButton>
        ))}
      </Box>
    </Box>
  )
}
