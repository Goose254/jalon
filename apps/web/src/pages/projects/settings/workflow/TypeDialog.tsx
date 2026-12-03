// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SyntheticEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTypeMutations } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import { TypeChip } from '@/pages/projects/settings/workflow/TypeChip'
import workflowClasses from '@/pages/projects/settings/workflow/Workflow.module.css'
import {
  TYPE_COLOR_KEYS,
  TYPE_ICON_KEYS,
} from '@/pages/projects/settings/workflow/workflow.constants'
import type { LabelKey, TypeDialogProps } from '@/pages/projects/settings/workflow/workflow.types'
import { WORKFLOW_NAME_MAX, workflowNameSchema } from '@/schemas/workflow/workflow.schemas'
import type { TypeChange } from '@/types/workflow/workflow.types'

const FIRST_ICON: string = 'task'
const FIRST_COLOR: string = 'blue'

/** Ajout d'un type, ou nom, icône, couleur et drapeau epic d'un type existant ; icône et couleur viennent de jeux fixes. */
export const TypeDialog = ({ projectId, type, opened, onClose }: TypeDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { create, update } = useTypeMutations(projectId)
  const [name, setName] = useState<string>(type?.name ?? '')
  const [icon, setIcon] = useState<string>(type?.icon ?? FIRST_ICON)
  const [color, setColor] = useState<string>(type?.color ?? FIRST_COLOR)
  const [isEpic, setIsEpic] = useState<boolean>(type?.isEpic ?? false)
  const [isSubtask, setIsSubtask] = useState<boolean>(type?.isSubtask ?? false)
  const [missing, setMissing] = useState<boolean>(false)
  const mutation = type === null ? create : update
  const key = mutation.isError ? definitionErrorKey(mutation.error) : null

  const close = (): void => {
    setName(type?.name ?? '')
    setIcon(type?.icon ?? FIRST_ICON)
    setColor(type?.color ?? FIRST_COLOR)
    setIsEpic(type?.isEpic ?? false)
    setIsSubtask(type?.isSubtask ?? false)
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
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    if (type === null) {
      create.mutate({ name: parsed.data, icon, color, isEpic, isSubtask }, { onSuccess: close })

      return
    }
    const change: TypeChange = {
      ...(parsed.data !== type.name ? { name: parsed.data } : {}),
      ...(icon !== type.icon ? { icon } : {}),
      ...(color !== type.color ? { color } : {}),
      ...(isEpic !== type.isEpic ? { isEpic } : {}),
      ...(isSubtask !== type.isSubtask ? { isSubtask } : {}),
    }
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: type.id, change }, { onSuccess: close })
  }

  // Un jeton hors des jeux proposés reste choisissable tant qu'on ne le change pas.
  const withCurrent = (keys: Record<string, LabelKey>, current: string): SelectOption[] => [
    ...(current in keys ? [] : [{ value: current, label: current }]),
    ...Object.entries(keys).map(([value, labelKey]: [string, LabelKey]): SelectOption => ({
      value,
      label: t(labelKey),
    })),
  ]

  return (
    <ConfirmDialog
      opened={opened}
      title={
        type === null ? t('workflow.types.dialog.addTitle') : t('workflow.types.dialog.editTitle')
      }
      confirmLabel={type === null ? t('common.add') : t('common.save')}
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
          label={t('workflow.types.dialog.name')}
          autoComplete="off"
          maxLength={WORKFLOW_NAME_MAX}
          data-autofocus
          value={name}
          error={
            missing
              ? t('workflow.types.dialog.nameMissing')
              : key === 'name_taken'
                ? t('errors.name_taken')
                : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('workflow.types.dialog.icon')}
          options={withCurrent(TYPE_ICON_KEYS, icon)}
          value={icon}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setIcon(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('workflow.types.dialog.color')}
          options={withCurrent(TYPE_COLOR_KEYS, color)}
          value={color}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setColor(event.currentTarget.value)
          }
        />
        <Box className={workflowClasses['preview']}>
          <TypeChip
            icon={icon}
            color={color}
          />
          <span>{t('workflow.types.dialog.preview')}</span>
        </Box>
        <CheckField
          label={t('workflow.types.dialog.isEpic')}
          hint={t('workflow.types.dialog.isEpicHint')}
          checked={isEpic}
          onChange={(value: boolean): void => {
            setIsEpic(value)
            setIsSubtask(value ? false : isSubtask)
          }}
        />
        <CheckField
          label={t('workflow.types.dialog.isSubtask')}
          hint={t('workflow.types.dialog.isSubtaskHint')}
          checked={isSubtask}
          disabled={type !== null && type.issueCount > 0}
          onChange={(value: boolean): void => {
            setIsSubtask(value)
            setIsEpic(value ? false : isEpic)
          }}
        />
        {mutation.isError && key !== 'name_taken' && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
