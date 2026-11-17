// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGroupMutations } from '@/hooks/admin/useGroups'
import type { GroupNameDialogProps } from '@/pages/admin/groups/groups.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import type { AdminGroup } from '@/types/admin/authz.types'

/** Nom d'un groupe : création ou renommage selon que `group` est donné. Un nom déjà pris est refusé et expliqué. */
export const GroupNameDialog = ({ opened, group, onClose }: GroupNameDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { create, rename } = useGroupMutations()
  const [name, setName] = useState<string>('')
  const [seen, setSeen] = useState<{ opened: boolean; id: string | null }>({
    opened: false,
    id: null,
  })
  const mutation = group === null ? create : rename

  // Le champ repart du nom courant à chaque ouverture.
  if (seen.opened !== opened || seen.id !== (group?.id ?? null)) {
    setSeen({ opened, id: group?.id ?? null })
    if (opened) {
      setName(group?.name ?? '')
    }
  }

  const close = (saved?: AdminGroup): void => {
    create.reset()
    rename.reset()
    onClose(saved)
  }

  const submit = (): void => {
    const trimmed: string = name.trim()
    if (trimmed === '' || mutation.isPending) {
      return
    }
    const onSuccess = (saved: AdminGroup): void => close(saved)
    if (group === null) {
      create.mutate(trimmed, { onSuccess })
    } else {
      rename.mutate({ id: group.id, name: trimmed }, { onSuccess })
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={group === null ? t('groups.create.title') : t('groups.rename.title')}
      confirmLabel={group === null ? t('groups.create.submit') : t('groups.rename.submit')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={(): void => close()}
    >
      <TextField
        label={t('groups.create.name')}
        value={name}
        maxLength={80}
        data-autofocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setName(event.currentTarget.value)
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            submit()
          }
        }}
      />
      {mutation.error && <AccessError error={mutation.error} />}
    </ConfirmDialog>
  )
}
