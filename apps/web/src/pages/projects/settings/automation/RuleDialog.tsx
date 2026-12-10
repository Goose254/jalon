// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTOMATION_RULE_NAME_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAutomationMutations } from '@/hooks/automation/useAutomationMutations'
import { ActionsList } from '@/pages/projects/settings/automation/ActionsList'
import classes from '@/pages/projects/settings/automation/Automation.module.css'
import { ConditionFields } from '@/pages/projects/settings/automation/ConditionFields'
import { TriggerFields } from '@/pages/projects/settings/automation/TriggerFields'
import { blankDraft, draftOf } from '@/pages/projects/settings/automation/automation.draft'
import { ruleSentence } from '@/pages/projects/settings/automation/automation.sentence'
import type {
  DraftErrors,
  RuleDialogProps,
  RuleDraft,
  RuleTarget,
  ValidationKey,
} from '@/pages/projects/settings/automation/automation.types'
import { changeOf, inputOf, previewOf } from '@/pages/projects/settings/automation/automation.utils'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import settingsClasses from '@/pages/projects/settings/shared/Settings.module.css'

/** Formulaire de départ d'une cible : la règle à modifier, sa copie renommée, l'exemple, ou un formulaire vide. */
const startOf = (target: RuleTarget | null, copySuffix: string): RuleDraft => {
  if (target === null) {
    return blankDraft()
  }
  if (target.kind === 'example') {
    return target.draft
  }

  return draftOf(
    target.rule,
    target.kind === 'duplicate'
      ? `${target.rule.name}${copySuffix}`.slice(0, AUTOMATION_RULE_NAME_MAX)
      : target.rule.name,
  )
}

/** Ajout, modification ou copie d'une règle : déclencheur, conditions, actions, et la phrase qui se lit à mesure. */
export const RuleDialog = ({
  projectId,
  target,
  context,
  opened,
  onClose,
}: RuleDialogProps): ReactElement => {
  const { t } = useTranslation(['projectSettings', 'tickets'])
  const { create, update } = useAutomationMutations(projectId)
  const copySuffix: string = t('automation.copySuffix')
  const [draft, setDraft] = useState<RuleDraft>(startOf(target, copySuffix))
  const [errors, setErrors] = useState<DraftErrors>({})
  const [shown, setShown] = useState<boolean>(opened)
  // Chaque ouverture repart de la cible telle que la liste la sert à ce moment.
  if (opened !== shown) {
    setShown(opened)
    if (opened) {
      setDraft(startOf(target, copySuffix))
      setErrors({})
    }
  }
  const editing: boolean = target?.kind === 'edit'
  const mutation = editing ? update : create
  const nameKey: ValidationKey | undefined = errors['name']
  const ruleKey: ValidationKey | undefined = errors['rule']

  const close = (): void => {
    setErrors({})
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    const result = inputOf(draft)
    if (result.input === null) {
      setErrors(result.errors)

      return
    }
    setErrors({})
    if (target?.kind !== 'edit') {
      create.mutate(result.input, { onSuccess: close })

      return
    }
    const change = changeOf(result.input, target.rule)
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: target.rule.id, change }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={
        editing
          ? t('automation.dialog.editTitle')
          : target?.kind === 'duplicate'
            ? t('automation.dialog.duplicateTitle')
            : t('automation.dialog.addTitle')
      }
      confirmLabel={editing ? t('common.save') : t('common.add')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={settingsClasses['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('automation.dialog.name')}
          autoComplete="off"
          maxLength={AUTOMATION_RULE_NAME_MAX}
          data-autofocus
          value={draft.name}
          error={
            nameKey === undefined
              ? undefined
              : t(`automation.validation.${nameKey}`, { max: AUTOMATION_RULE_NAME_MAX })
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setDraft({ ...draft, name: event.currentTarget.value })
          }
        />
        <Box className={classes['preview']}>
          <span className={classes['previewLabel']}>{t('automation.dialog.preview')}</span>
          {ruleSentence(t, previewOf(draft), context)}
        </Box>
        <TriggerFields
          draft={draft}
          context={context}
          errors={errors}
          onChange={setDraft}
        />
        <ConditionFields
          draft={draft}
          context={context}
          errors={errors}
          onChange={setDraft}
        />
        <ActionsList
          draft={draft}
          context={context}
          errors={errors}
          onChange={setDraft}
        />
        {ruleKey !== undefined && (
          <p className={classes['error']}>{t(`automation.validation.${ruleKey}`)}</p>
        )}
        {mutation.isError && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
