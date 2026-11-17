// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRoleMutations } from '@/hooks/admin/useRoles'
import type { NewRoleDialogProps } from '@/pages/admin/roles/roles.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import type { AdminRole, NewRoleInput, RoleScope } from '@/types/admin/authz.types'
import { roleLabel } from '@/utils/roleLabels'

const SCOPES: readonly RoleScope[] = ['instance', 'project', 'space']

/** Création d'un rôle : un nom, une portée, et au besoin la copie d'un rôle existant de cette portée. */
export const NewRoleDialog = ({ creation, roles, onClose }: NewRoleDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { create } = useRoleMutations()
  const source: AdminRole | null = creation?.source ?? null
  const [name, setName] = useState<string>('')
  const [scope, setScope] = useState<RoleScope>('instance')
  const [copyFrom, setCopyFrom] = useState<string>('')

  // Une duplication fixe la portée et la source ; la boîte repart à zéro à chaque ouverture.
  const [openedFor, setOpenedFor] = useState<NewRoleDialogProps['creation']>(null)
  if (creation !== openedFor) {
    setOpenedFor(creation)
    setName(source === null ? '' : t('newRole.copyName', { name: roleLabel(source) }))
    setScope(source?.scope ?? 'instance')
    setCopyFrom(source?.id ?? '')
  }

  const sources: SelectOption[] = [
    { value: '', label: t('newRole.noCopy') },
    ...roles
      .filter((role: AdminRole): boolean => role.scope === scope)
      .map((role: AdminRole): SelectOption => ({ value: role.id, label: roleLabel(role) })),
  ]
  const scopes: SegmentedFilterOption[] = SCOPES.map((value: RoleScope): SegmentedFilterOption => ({
    value,
    label: t(`roles.scope.${value}`),
  }))

  const close = (created?: AdminRole): void => {
    create.reset()
    onClose(created)
  }

  const submit = (): void => {
    const input: NewRoleInput = {
      name: name.trim(),
      ...(copyFrom === '' ? { scope, keys: [] } : { copyFrom }),
    }
    create.mutate(input, { onSuccess: (created: AdminRole): void => close(created) })
  }

  return (
    <ConfirmDialog
      opened={creation !== null}
      title={source === null ? t('newRole.title') : t('newRole.duplicateTitle')}
      confirmLabel={t('newRole.submit')}
      loading={create.isPending}
      onConfirm={(): void => (name.trim() === '' ? undefined : submit())}
      onCancel={(): void => close()}
    >
      <TextField
        label={t('newRole.name')}
        value={name}
        maxLength={80}
        data-autofocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setName(event.currentTarget.value)
        }
      />
      {source === null && (
        <SegmentedFilter
          options={scopes}
          value={scope}
          label={t('newRole.scope')}
          onChange={(value: string): void => {
            setScope(value as RoleScope)
            setCopyFrom('')
          }}
        />
      )}
      <SelectField
        label={t('newRole.copyFrom')}
        hint={t('newRole.copyHint')}
        value={copyFrom}
        disabled={source !== null}
        options={sources}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setCopyFrom(event.currentTarget.value)
        }
      />
      {create.error && <AccessError error={create.error} />}
    </ConfirmDialog>
  )
}
