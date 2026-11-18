// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import { GroupPicker } from '@/components/ui/molecules/pickers/GroupPicker'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useMemberMutations } from '@/hooks/projects/useProjectMutations'
import { MemberError } from '@/pages/projects/members/MemberError'
import { ServiceAccountHint } from '@/pages/projects/members/ServiceAccountHint'
import type { AddMemberDialogProps } from '@/pages/projects/members/members.types'
import classes from '@/pages/projects/shared/Projects.module.css'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'
import type { GrantableRole, PrincipalType } from '@/types/projects/projects.types'
import { roleLabel } from '@/utils/roleLabels'

/** Rôle proposé d'emblée : « Membre » s'il est accordable, sinon le premier rôle accordable. */
const defaultRoleId = (roles: readonly GrantableRole[]): string =>
  (
    roles.find(
      (role: GrantableRole): boolean => role.slug === 'project-member' && role.grantable,
    ) ?? roles.find((role: GrantableRole): boolean => role.grantable)
  )?.id ?? ''

/** Ajout d'un membre : une personne ou un groupe, et un rôle parmi ceux que l'on peut accorder. */
export const AddMemberDialog = ({
  projectId,
  roles,
  rolesFailed,
  opened,
  onClose,
}: AddMemberDialogProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { add } = useMemberMutations(projectId)
  const [kind, setKind] = useState<PrincipalType>('user')
  const [user, setUser] = useState<DirectoryUser | null>(null)
  const [group, setGroup] = useState<DirectoryGroup | null>(null)
  const [chosenRole, setChosenRole] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const roleId: string = chosenRole === '' && roles !== null ? defaultRoleId(roles) : chosenRole

  const close = (): void => {
    setKind('user')
    setUser(null)
    setGroup(null)
    setChosenRole('')
    setMissing(false)
    add.reset()
    onClose()
  }

  const submit = (): void => {
    const principalId: string | undefined = kind === 'user' ? user?.id : group?.id
    if (add.isPending) {
      return
    }
    if (principalId === undefined || roleId === '') {
      setMissing(true)

      return
    }
    setMissing(false)
    add.mutate({ principalType: kind, principalId, role: roleId }, { onSuccess: close })
  }

  const roleOptions: SelectOption[] = (roles ?? []).map((role: GrantableRole): SelectOption => ({
    value: role.id,
    label: role.grantable
      ? roleLabel(role)
      : t('members.table.roleReason', { role: roleLabel(role) }),
    disabled: !role.grantable,
  }))

  return (
    <ConfirmDialog
      opened={opened}
      title={t('members.addDialog.title')}
      confirmLabel={t('members.addDialog.submit')}
      loading={add.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <SegmentedFilter
          options={[
            { value: 'user', label: t('members.addDialog.user') },
            { value: 'group', label: t('members.addDialog.group') },
          ]}
          value={kind}
          onChange={(value: string): void => {
            setKind(value as PrincipalType)
            setMissing(false)
            add.reset()
          }}
          label={t('members.addDialog.kind')}
        />
        {kind === 'user' ? (
          <UserPicker
            value={user}
            onChange={setUser}
            autoFocus
          />
        ) : (
          <GroupPicker
            value={group}
            onChange={setGroup}
            autoFocus
          />
        )}
        <ServiceAccountHint />
        {rolesFailed ? (
          <InlineAlert tone="danger">{t('members.addDialog.rolesFailed')}</InlineAlert>
        ) : (
          <SelectField
            label={t('members.addDialog.role')}
            options={roleOptions}
            value={roleId}
            disabled={roles === null}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setChosenRole(event.currentTarget.value)
            }
          />
        )}
        {missing && <InlineAlert tone="danger">{t('members.addDialog.choose')}</InlineAlert>}
        {add.isError && <MemberError error={add.error} />}
      </Box>
    </ConfirmDialog>
  )
}
