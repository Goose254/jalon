// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import { GroupPicker } from '@/components/ui/molecules/pickers/GroupPicker'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGrantMutations } from '@/hooks/admin/useGrants'
import { useRolesQuery } from '@/hooks/admin/useRoles'
import type { AddGrantDialogProps, GrantPrincipal } from '@/pages/admin/grants/grants.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import type { AdminRole } from '@/types/admin/authz.types'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'
import { roleLabel } from '@/utils/roleLabels'

/** Accord d'un rôle d'instance à une personne ou à un groupe. Les refus du serveur (droits, doublon, compte inactif) s'expliquent dans la boîte. */
export const AddGrantDialog = ({ opened, onClose }: AddGrantDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { add } = useGrantMutations()
  const roles = useRolesQuery()
  const [type, setType] = useState<GrantPrincipal>('user')
  const [user, setUser] = useState<DirectoryUser | null>(null)
  const [group, setGroup] = useState<DirectoryGroup | null>(null)
  const [role, setRole] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const principalId: string | undefined = (type === 'user' ? user?.id : group?.id) ?? undefined

  const options: SelectOption[] = [
    { value: '', label: t('addGrant.rolePlaceholder') },
    ...(roles.data ?? [])
      .filter((candidate: AdminRole): boolean => candidate.scope === 'instance')
      .map((candidate: AdminRole): SelectOption => ({
        value: candidate.id,
        label: roleLabel(candidate),
      })),
  ]

  const close = (): void => {
    add.reset()
    setType('user')
    setUser(null)
    setGroup(null)
    setRole('')
    setMissing(false)
    onClose()
  }

  const submit = (): void => {
    if (principalId === undefined || role === '') {
      setMissing(true)

      return
    }
    add.mutate({ principalType: type, principalId, role }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('addGrant.title')}
      confirmLabel={t('addGrant.submit')}
      loading={add.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <SegmentedFilter
        options={[
          { value: 'user', label: t('addGrant.user') },
          { value: 'group', label: t('addGrant.group') },
        ]}
        value={type}
        label={t('addGrant.type')}
        onChange={(value: string): void => {
          setType(value as GrantPrincipal)
          add.reset()
        }}
      />
      {type === 'user' ? (
        <UserPicker
          value={user}
          onChange={setUser}
          error={missing && user === null ? t('addGrant.missingUser') : undefined}
        />
      ) : (
        <GroupPicker
          value={group}
          onChange={setGroup}
          error={missing && group === null ? t('addGrant.missingGroup') : undefined}
        />
      )}
      <SelectField
        label={t('addGrant.role')}
        hint={type === 'group' ? t('addGrant.groupHint') : undefined}
        value={role}
        options={options}
        error={missing && role === '' ? t('addGrant.missingRole') : undefined}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setRole(event.currentTarget.value)
        }
      />
      {add.error && (
        <AccessError
          error={add.error}
          forbidden={t('addGrant.forbidden')}
        />
      )}
    </ConfirmDialog>
  )
}
