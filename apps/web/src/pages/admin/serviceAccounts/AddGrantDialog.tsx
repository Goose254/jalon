// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRolesQuery } from '@/hooks/admin/useRoles'
import { useGrantMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import { TargetPicker } from '@/pages/admin/serviceAccounts/TargetPicker'
import type { AddGrantDialogProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import type { AdminRole } from '@/types/admin/authz.types'
import type { GrantScope } from '@/types/integrations/serviceAccounts.types'
import { roleLabel } from '@/utils/roleLabels'

/**
 * Accord d'un rôle de projet ou d'espace à un compte de service. Les rôles d'instance ne sont jamais proposés ; les
 * refus du serveur (droits, doublon, compte désactivé) s'expliquent dans la boîte.
 */
export const AddGrantDialog = ({ account, opened, onClose }: AddGrantDialogProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { add } = useGrantMutations()
  const roles = useRolesQuery()
  const [scope, setScope] = useState<GrantScope>('project')
  const [targetId, setTargetId] = useState<string>('')
  const [role, setRole] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)

  const options: SelectOption[] = [
    { value: '', label: t('grants.add.rolePlaceholder') },
    ...(roles.data ?? [])
      .filter((candidate: AdminRole): boolean => candidate.scope === scope)
      .map((candidate: AdminRole): SelectOption => ({
        value: candidate.id,
        label: roleLabel(candidate),
      })),
  ]

  const close = (): void => {
    add.reset()
    setScope('project')
    setTargetId('')
    setRole('')
    setMissing(false)
    onClose()
  }

  const submit = (): void => {
    if (add.isPending) {
      return
    }
    if (targetId === '' || role === '') {
      return setMissing(true)
    }
    setMissing(false)
    add.mutate({ accountId: account.id, role, scope, targetId }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('grants.add.title', { name: account.name })}
      confirmLabel={t('common.add')}
      loading={add.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <SegmentedFilter
          label={t('grants.add.scope')}
          value={scope}
          options={[
            { value: 'project', label: t('grants.add.scopeProject') },
            { value: 'space', label: t('grants.add.scopeSpace') },
          ]}
          onChange={(value: string): void => {
            setScope(value as GrantScope)
            setTargetId('')
            setRole('')
            setMissing(false)
            add.reset()
          }}
        />
        <TargetPicker
          scope={scope}
          value={targetId}
          error={missing && targetId === '' ? t('grants.add.targetMissing') : undefined}
          onChange={setTargetId}
        />
        <SelectField
          label={t('grants.add.role')}
          hint={t('grants.add.roleHint')}
          value={role}
          disabled={roles.data === undefined}
          options={options}
          error={missing && role === '' ? t('grants.add.roleMissing') : undefined}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setRole(event.currentTarget.value)
          }
        />
        {roles.isError && <InlineAlert tone="danger">{t('grants.add.rolesFailed')}</InlineAlert>}
        {add.isError && (
          <IntegrationError
            error={add.error}
            forbidden={t('grants.add.forbidden')}
          />
        )}
      </Box>
    </ConfirmDialog>
  )
}
