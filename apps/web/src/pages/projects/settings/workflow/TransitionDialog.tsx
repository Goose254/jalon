// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SyntheticEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTransitionMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { TransitionDialogProps } from '@/pages/projects/settings/workflow/workflow.types'
import { sameRoles, sortedStatuses } from '@/pages/projects/settings/workflow/workflow.utils'
import { WORKFLOW_NAME_MAX, workflowNameSchema } from '@/schemas/workflow/workflow.schemas'
import type { GrantableRole } from '@/types/projects/projects.types'
import type { IssueStatus, TransitionChange } from '@/types/workflow/workflow.types'
import { roleLabel } from '@/utils/roleLabels'

/** Valeur de la liste « depuis » qui désigne n'importe quel statut. */
const ANY: string = ''

/** Ajout ou modification d'une transition : nom, départ, arrivée et rôles qui peuvent la faire. */
export const TransitionDialog = ({
  projectId,
  transition,
  statuses,
  roles,
  rolesFailed,
  opened,
  onClose,
}: TransitionDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { create, update } = useTransitionMutations(projectId)
  const ordered: IssueStatus[] = sortedStatuses(statuses)
  const [name, setName] = useState<string>(transition?.name ?? '')
  const [from, setFrom] = useState<string>(transition?.fromStatusId ?? ANY)
  const [to, setTo] = useState<string>(transition?.toStatusId ?? ordered[0]?.id ?? '')
  const [roleIds, setRoleIds] = useState<string[]>(transition?.roleIds ?? [])
  const [missing, setMissing] = useState<boolean>(false)
  const mutation = transition === null ? create : update
  const rolesKnown: boolean = roles !== null && !rolesFailed

  const close = (): void => {
    setName(transition?.name ?? '')
    setFrom(transition?.fromStatusId ?? ANY)
    setTo(transition?.toStatusId ?? ordered[0]?.id ?? '')
    setRoleIds(transition?.roleIds ?? [])
    setMissing(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    const parsed = workflowNameSchema.safeParse(name)
    if (mutation.isPending) {
      return
    }
    if (!parsed.success || to === '') {
      setMissing(true)

      return
    }
    setMissing(false)
    const fromStatusId: string | null = from === ANY ? null : from
    if (transition === null) {
      create.mutate(
        { name: parsed.data, fromStatusId, toStatusId: to, roleIds },
        { onSuccess: close },
      )

      return
    }
    // Sans rôles lisibles, la liste n'est pas renvoyée : le serveur garde celle de la transition.
    const change: TransitionChange = {
      ...(parsed.data !== transition.name ? { name: parsed.data } : {}),
      ...(fromStatusId !== transition.fromStatusId ? { fromStatusId } : {}),
      ...(to !== transition.toStatusId ? { toStatusId: to } : {}),
      ...(rolesKnown && !sameRoles(roleIds, transition.roleIds) ? { roleIds } : {}),
    }
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: transition.id, change }, { onSuccess: close })
  }

  const toggleRole = (id: string, checked: boolean): void =>
    setRoleIds((current: string[]): string[] =>
      checked ? [...current, id] : current.filter((other: string): boolean => other !== id),
    )

  const statusOptions: SelectOption[] = ordered.map((status: IssueStatus): SelectOption => ({
    value: status.id,
    label: status.name,
  }))

  return (
    <ConfirmDialog
      opened={opened}
      title={
        transition === null
          ? t('workflow.transitions.dialog.addTitle')
          : t('workflow.transitions.dialog.editTitle')
      }
      confirmLabel={transition === null ? t('common.add') : t('common.save')}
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
        <TextField
          label={t('workflow.transitions.dialog.name')}
          autoComplete="off"
          maxLength={WORKFLOW_NAME_MAX}
          data-autofocus
          value={name}
          error={
            missing && !workflowNameSchema.safeParse(name).success
              ? t('workflow.transitions.dialog.nameMissing')
              : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('workflow.transitions.dialog.from')}
          options={[
            { value: ANY, label: t('workflow.transitions.dialog.fromAny') },
            ...statusOptions,
          ]}
          value={from}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setFrom(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('workflow.transitions.dialog.to')}
          options={statusOptions}
          value={to}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setTo(event.currentTarget.value)
          }
        />
        <Box
          component="fieldset"
          className={classes['group']}
        >
          <legend className={classes['groupLabel']}>
            {t('workflow.transitions.dialog.roles')}
          </legend>
          <p className={classes['groupHint']}>{t('workflow.transitions.dialog.rolesHint')}</p>
          {rolesFailed && (
            <InlineAlert tone="warn">{t('workflow.transitions.dialog.rolesFailed')}</InlineAlert>
          )}
          {roles === null && !rolesFailed && (
            <LoadingState
              variant="inline"
              label={t('workflow.transitions.dialog.rolesLoading')}
            />
          )}
          {roles !== null &&
            !rolesFailed &&
            roles.map((role: GrantableRole): ReactElement => (
              <CheckField
                key={role.id}
                label={roleLabel(role)}
                checked={roleIds.includes(role.id)}
                onChange={(checked: boolean): void => toggleRole(role.id, checked)}
              />
            ))}
        </Box>
        {rolesKnown && roleIds.length > 0 && (
          <InlineAlert tone="info">{t('workflow.transitions.dialog.restrictNote')}</InlineAlert>
        )}
        {mutation.isError && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
