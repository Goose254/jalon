// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { GITLAB_AUTOMATION_TRIGGERS, type GitlabAutomationTrigger } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAutomationMutations } from '@/hooks/gitlab/useAutomations'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import type {
  AutomationDialogProps,
  AutomationMissing,
} from '@/pages/projects/settings/gitlab/automations/automations.types'
import { CATEGORY_TONES } from '@/pages/projects/settings/workflow/workflow.constants'
import { BRANCH_PATTERN } from '@/schemas/gitlab/gitlab.schemas'
import type { AutomationChange, AutomationLink } from '@/types/gitlab/gitlab.types'
import type { IssueStatus } from '@/types/workflow/workflow.types'

/**
 * Création ou modification d'une règle : dépôt, événement, motif de branche facultatif, statut visé, option
 * « aussi depuis un statut terminé » et activation. Le dépôt d'une règle existante ne change pas.
 */
export const AutomationDialog = ({
  projectId,
  automation,
  links,
  opened,
  onClose,
}: AutomationDialogProps): ReactElement => {
  const { t } = useTranslation(['gitlab', 'projectSettings'])
  const { create, update } = useAutomationMutations(projectId)
  const workflow = useWorkflowQuery(projectId)
  const [linkId, setLinkId] = useState<string>(
    automation?.link.id ?? (links.length === 1 ? (links[0]?.id ?? '') : ''),
  )
  const [trigger, setTrigger] = useState<GitlabAutomationTrigger>(
    automation?.trigger ?? 'merge_request_merged',
  )
  const [pattern, setPattern] = useState<string>(automation?.targetBranchPattern ?? '')
  const [statusId, setStatusId] = useState<string>(automation?.targetStatus.id ?? '')
  const [fromDone, setFromDone] = useState<boolean>(automation?.fromDone ?? false)
  const [enabled, setEnabled] = useState<boolean>(automation?.enabled ?? true)
  const [missing, setMissing] = useState<AutomationMissing>(null)
  const mutation = automation === null ? create : update
  const statuses: IssueStatus[] = [...(workflow.data?.statuses ?? [])].sort(
    (a: IssueStatus, b: IssueStatus): number => a.position - b.position,
  )
  const chosen: IssueStatus | undefined = statuses.find(
    (status: IssueStatus): boolean => status.id === statusId,
  )

  const close = (): void => {
    setLinkId(automation?.link.id ?? (links.length === 1 ? (links[0]?.id ?? '') : ''))
    setTrigger(automation?.trigger ?? 'merge_request_merged')
    setPattern(automation?.targetBranchPattern ?? '')
    setStatusId(automation?.targetStatus.id ?? '')
    setFromDone(automation?.fromDone ?? false)
    setEnabled(automation?.enabled ?? true)
    setMissing(null)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    const cleanPattern: string = pattern.trim()
    if (linkId === '') {
      return setMissing('link')
    }
    if (statusId === '') {
      return setMissing('status')
    }
    if (cleanPattern !== '' && !BRANCH_PATTERN.test(cleanPattern)) {
      return setMissing('pattern')
    }
    setMissing(null)
    const targetBranchPattern: string | null = cleanPattern === '' ? null : cleanPattern
    if (automation === null) {
      return create.mutate(
        { linkId, trigger, targetBranchPattern, targetStatusId: statusId, fromDone, enabled },
        { onSuccess: close },
      )
    }
    const change: AutomationChange = {
      ...(trigger !== automation.trigger ? { trigger } : {}),
      ...(targetBranchPattern !== automation.targetBranchPattern ? { targetBranchPattern } : {}),
      ...(statusId !== automation.targetStatus.id ? { targetStatusId: statusId } : {}),
      ...(fromDone !== automation.fromDone ? { fromDone } : {}),
      ...(enabled !== automation.enabled ? { enabled } : {}),
    }
    if (Object.keys(change).length === 0) {
      return close()
    }
    update.mutate({ id: automation.id, change }, { onSuccess: close })
  }

  const linkOptions: SelectOption[] = [
    { value: '', label: t('automations.dialog.linkChoose') },
    ...links.map((link: AutomationLink): SelectOption => ({
      value: link.id,
      label: link.enabled
        ? link.repository
        : t('automations.dialog.linkDisabled', { repository: link.repository }),
    })),
  ]
  const triggerOptions: SelectOption[] = GITLAB_AUTOMATION_TRIGGERS.map(
    (value: GitlabAutomationTrigger): SelectOption => ({
      value,
      label: t(`automations.trigger.${value}`),
    }),
  )
  const statusOptions: SelectOption[] = [
    { value: '', label: t('automations.dialog.statusChoose') },
    ...statuses.map((status: IssueStatus): SelectOption => ({
      value: status.id,
      label: status.name,
    })),
  ]

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={
        automation === null ? t('automations.dialog.addTitle') : t('automations.dialog.editTitle')
      }
      confirmLabel={automation === null ? t('common.add') : t('common.save')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <InlineAlert tone="info">{t('automations.dialog.workflowNote')}</InlineAlert>
        <SelectField
          label={t('automations.dialog.link')}
          hint={automation === null ? undefined : t('automations.dialog.linkFixed')}
          options={linkOptions}
          value={linkId}
          disabled={automation !== null}
          error={missing === 'link' ? t('automations.dialog.linkMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setLinkId(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('automations.dialog.trigger')}
          options={triggerOptions}
          value={trigger}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setTrigger(event.currentTarget.value as GitlabAutomationTrigger)
          }
        />
        <TextField
          label={t('automations.dialog.pattern')}
          hint={t('automations.dialog.patternHint')}
          placeholder={t('automations.dialog.patternPlaceholder')}
          autoComplete="off"
          mono
          value={pattern}
          error={missing === 'pattern' ? t('automations.dialog.patternInvalid') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setPattern(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('automations.dialog.status')}
          options={statusOptions}
          value={statusId}
          disabled={workflow.data === undefined}
          error={missing === 'status' ? t('automations.dialog.statusMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setStatusId(event.currentTarget.value)
          }
        />
        {chosen !== undefined && (
          <Box className={classes['note']}>
            {t('automations.dialog.category')}{' '}
            <StatusBadge tone={CATEGORY_TONES[chosen.category]}>
              {t(`projectSettings:workflow.categories.${chosen.category}`)}
            </StatusBadge>
          </Box>
        )}
        <CheckField
          label={t('automations.dialog.fromDone')}
          hint={t('automations.dialog.fromDoneHint')}
          checked={fromDone}
          onChange={setFromDone}
        />
        <SwitchField
          label={t('automations.dialog.enabled')}
          checked={enabled}
          onChange={setEnabled}
        />
        {mutation.isError && <GitlabError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
