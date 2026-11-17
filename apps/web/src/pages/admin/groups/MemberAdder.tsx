// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { UserPicker } from '@/components/ui/molecules/pickers/UserPicker'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { MemberAdderProps } from '@/pages/admin/groups/groups.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import type { DirectoryUser } from '@/types/directory/directory.types'

/** Ajout d'un membre : on choisit une personne, puis on l'ajoute. Les refus du serveur s'expliquent sous le champ. */
export const MemberAdder = ({ groupId, addMember }: MemberAdderProps): ReactElement => {
  const { t } = useTranslation('admin')
  const [user, setUser] = useState<DirectoryUser | null>(null)

  const add = (): void => {
    if (user !== null) {
      addMember.mutate({ groupId, userId: user.id }, { onSuccess: (): void => setUser(null) })
    }
  }

  return (
    <Box className={classes['adder']}>
      <UserPicker
        value={user}
        onChange={(picked: DirectoryUser | null): void => {
          addMember.reset()
          setUser(picked)
        }}
      />
      {addMember.error && (
        <AccessError
          error={addMember.error}
          forbidden={t('groupPanel.forbiddenAdd')}
        />
      )}
      <PrimaryButton
        disabled={user === null}
        loading={addMember.isPending}
        onClick={add}
      >
        {t('groupPanel.add')}
      </PrimaryButton>
      {user === null && <p className={classes['note']}>{t('groupPanel.addHint')}</p>}
    </Box>
  )
}
