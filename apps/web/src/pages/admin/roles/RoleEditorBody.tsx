// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useRoleMutations } from '@/hooks/admin/useRoles'
import { ChangeSummary } from '@/pages/admin/roles/ChangeSummary'
import { DeleteRoleDialog } from '@/pages/admin/roles/DeleteRoleDialog'
import { PermissionMatrix } from '@/pages/admin/roles/PermissionMatrix'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { RoleEditorBodyProps } from '@/pages/admin/roles/roles.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { RoleChange } from '@/types/admin/authz.types'

/**
 * Corps de l'éditeur : un rôle système se lit seulement (avec de quoi le dupliquer) ; un rôle personnalisé
 * se renomme, se coche, se résume avant l'enregistrement et se supprime.
 */
export const RoleEditorBody = ({
  role,
  draft,
  catalogue,
  areas,
  onDuplicate,
  onDeleted,
}: RoleEditorBodyProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { update } = useRoleMutations()
  const [deleting, setDeleting] = useState<boolean>(false)
  const keysChanged: boolean = draft.diff.added.length > 0 || draft.diff.removed.length > 0
  const nameValid: boolean = draft.name.trim() !== ''

  const save = (): void => {
    const change: RoleChange = {
      ...(draft.nameChanged ? { name: draft.name.trim() } : {}),
      ...(keysChanged ? { keys: [...draft.keys] } : {}),
    }
    update.mutate({ id: role.id, change })
  }

  const matrix: ReactElement = catalogue.isError ? (
    <AdminFailure
      error={catalogue.error}
      onRetry={(): void => void catalogue.refetch()}
    />
  ) : catalogue.data === undefined ? (
    <TableSkeleton rows={4} />
  ) : (
    <PermissionMatrix
      areas={areas}
      selected={draft.keys}
      readOnly={role.isSystem}
      onToggle={draft.toggle}
    />
  )

  if (role.isSystem) {
    return (
      <Box className={classes['body']}>
        <InlineAlert tone="info">{t('roleEditor.systemNote')}</InlineAlert>
        <Box className={classes['actions']}>
          <PrimaryButton onClick={(): void => onDuplicate(role)}>
            {t('roleEditor.duplicate')}
          </PrimaryButton>
        </Box>
        {matrix}
      </Box>
    )
  }

  return (
    <Box className={classes['body']}>
      <TextField
        label={t('roleEditor.name')}
        value={draft.name}
        maxLength={80}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          draft.setName(event.currentTarget.value)
        }
      />
      {matrix}
      {draft.dirty && <ChangeSummary diff={draft.diff} />}
      {keysChanged && (
        <InlineAlert tone="warn">
          {role.grantCount === 0
            ? t('roleEditor.immediateNone')
            : t('roleEditor.immediate', { count: role.grantCount })}
        </InlineAlert>
      )}
      {update.error && (
        <AccessError
          error={update.error}
          forbidden={t('roleEditor.forbiddenSave')}
        />
      )}
      {update.isSuccess && !draft.dirty && (
        <InlineAlert tone="ok">{t('roleEditor.saved')}</InlineAlert>
      )}
      <Box className={classes['actions']}>
        <PrimaryButton
          loading={update.isPending}
          disabled={!draft.dirty || !nameValid}
          onClick={save}
        >
          {t('roleEditor.save')}
        </PrimaryButton>
        <DefaultButton
          disabled={!draft.dirty || update.isPending}
          onClick={draft.reset}
        >
          {t('roleEditor.revert')}
        </DefaultButton>
      </Box>
      <section className={classes['danger']}>
        <SectionTitle level={3}>{t('roleEditor.delete.section')}</SectionTitle>
        {role.grantCount > 0 && (
          <p className={classes['note']}>
            {t('roleEditor.delete.inUse', { count: role.grantCount })}
          </p>
        )}
        <DangerButton onClick={(): void => setDeleting(true)}>
          {t('roleEditor.delete.open')}
        </DangerButton>
      </section>
      <DeleteRoleDialog
        role={role}
        opened={deleting}
        onClose={(): void => setDeleting(false)}
        onDeleted={onDeleted}
      />
    </Box>
  )
}
