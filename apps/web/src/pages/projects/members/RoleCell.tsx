// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { RoleCellProps } from '@/pages/projects/members/members.types'
import classes from '@/pages/projects/shared/Projects.module.css'
import type { GrantableRole } from '@/types/projects/projects.types'
import { roleLabel } from '@/utils/roleLabels'

/**
 * Rôle d'un membre : un texte, ou une liste de choix pour qui gère les membres. Un rôle que la personne
 * ne peut pas accorder reste visible mais désactivé, avec la raison dans son libellé.
 */
export const RoleCell = ({
  member,
  roles,
  canManage,
  pending,
  onChange,
}: RoleCellProps): ReactElement | string => {
  const { t } = useTranslation('projects')

  if (!canManage || roles.length === 0) {
    return roleLabel(member.role)
  }

  const options: SelectOption[] = roles.map((role: GrantableRole): SelectOption => {
    const keepsCurrent: boolean = role.id === member.role.id
    const blocked: boolean = !role.grantable && !keepsCurrent

    return {
      value: role.id,
      label: blocked ? t('members.table.roleReason', { role: roleLabel(role) }) : roleLabel(role),
      disabled: blocked,
    }
  })

  return (
    <Box className={classes['roleSelect']}>
      <SelectField
        aria-label={t('members.table.roleOf', { name: member.name })}
        options={options}
        value={member.role.id}
        disabled={pending}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange(event.currentTarget.value)
        }
      />
    </Box>
  )
}
