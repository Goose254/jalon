// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PermissionAreaGroup } from '@/pages/admin/roles/PermissionAreaGroup'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { PermissionMatrixProps } from '@/pages/admin/roles/roles.types'
import type { PermissionArea } from '@/types/admin/authz.types'

/** Matrice des clés d'un rôle, domaine par domaine ; chaque case se manipule au clavier. */
export const PermissionMatrix = ({
  areas,
  selected,
  readOnly,
  onToggle,
}: PermissionMatrixProps): ReactElement => {
  return (
    <Box className={classes['matrix']}>
      {areas.map((area: PermissionArea): ReactElement => (
        <PermissionAreaGroup
          key={area.area}
          area={area}
          selected={selected}
          readOnly={readOnly}
          onToggle={onToggle}
        />
      ))}
    </Box>
  )
}
