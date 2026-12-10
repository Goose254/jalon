// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTOMATION_ACTIONS_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ActionFields } from '@/pages/projects/settings/automation/ActionFields'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import { blankAction } from '@/pages/projects/settings/automation/automation.draft'
import type {
  ActionDraft,
  RuleFieldsProps,
} from '@/pages/projects/settings/automation/automation.types'
import { moveAction } from '@/pages/projects/settings/automation/automation.utils'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'

/** Actions d'une règle, dans l'ordre : chacune se monte, se descend ou se retire par des boutons. */
export const ActionsList = ({
  draft,
  context,
  errors,
  onChange,
}: RuleFieldsProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const actions: ActionDraft[] = draft.actions
  const set = (next: ActionDraft[]): void => onChange({ ...draft, actions: next })
  const listError = errors['actions']

  return (
    <Box
      component="fieldset"
      className={settingsClasses['group']}
    >
      <legend className={settingsClasses['groupLabel']}>{t('automation.dialog.actions')}</legend>
      <p className={settingsClasses['groupHint']}>{t('automation.dialog.actionsHint')}</p>
      {actions.map((action: ActionDraft, index: number): ReactElement => {
        const number: number = index + 1

        return (
          <Box
            key={action.key}
            component="fieldset"
            className={classes['action']}
          >
            <legend className="jl-sr-only">
              {t('automation.dialog.actionN', { index: number })}
            </legend>
            <Box className={classes['actionHead']}>
              <span aria-hidden="true">{t('automation.dialog.actionN', { index: number })}</span>
              <Box className={classes['actionTools']}>
                <DefaultButton
                  size="sm"
                  aria-label={t('automation.dialog.moveUp', { index: number })}
                  disabled={index === 0}
                  className={settingsClasses['moveUp']}
                  onClick={(): void => set(moveAction(actions, index, -1))}
                >
                  <Icon name="chevD" />
                </DefaultButton>
                <DefaultButton
                  size="sm"
                  aria-label={t('automation.dialog.moveDown', { index: number })}
                  disabled={index === actions.length - 1}
                  onClick={(): void => set(moveAction(actions, index, 1))}
                >
                  <Icon name="chevD" />
                </DefaultButton>
                <DangerButton
                  size="sm"
                  aria-label={t('automation.dialog.removeAction', { index: number })}
                  disabled={actions.length === 1}
                  onClick={(): void =>
                    set(actions.filter((other: ActionDraft): boolean => other.key !== action.key))
                  }
                >
                  <Icon name="x" />
                </DangerButton>
              </Box>
            </Box>
            <ActionFields
              action={action}
              index={index}
              context={context}
              errors={errors}
              onChange={(patch: Partial<ActionDraft>): void =>
                set(
                  actions.map((other: ActionDraft): ActionDraft =>
                    other.key === action.key ? { ...other, ...patch } : other,
                  ),
                )
              }
            />
          </Box>
        )
      })}
      {listError !== undefined && (
        <p className={classes['error']}>{t(`automation.validation.${listError}`)}</p>
      )}
      {actions.length < AUTOMATION_ACTIONS_MAX && (
        <Box>
          <DefaultButton
            size="sm"
            leftSection={<Icon name="plus" />}
            onClick={(): void => set([...actions, blankAction()])}
          >
            {t('automation.dialog.addAction')}
          </DefaultButton>
        </Box>
      )}
    </Box>
  )
}
