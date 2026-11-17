// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import type { KeyDiff, RoleDraft } from '@/pages/admin/roles/roles.types'
import { diffKeys } from '@/pages/admin/roles/roles.utils'
import type { AdminRole } from '@/types/admin/authz.types'

type DraftState = {
  roleId: string | null
  name: string
  keys: ReadonlySet<string>
}

const initialState = (role: AdminRole | null): DraftState => ({
  roleId: role?.id ?? null,
  name: role?.name ?? '',
  keys: new Set<string>(role?.keys ?? []),
})

/**
 * Brouillon d'un rôle : le nom et les clés cochées, comparés à l'état enregistré. Il repart de zéro quand un
 * autre rôle s'ouvre ; après un enregistrement, le rôle rechargé rejoint le brouillon et plus rien n'est en attente.
 * `order` donne l'ordre du catalogue pour lister les changements.
 */
export const useRoleDraft = (role: AdminRole | null, order: readonly string[]): RoleDraft => {
  const [state, setState] = useState<DraftState>((): DraftState => initialState(role))
  const current: DraftState = (role?.id ?? null) === state.roleId ? state : initialState(role)
  if (current !== state) {
    setState(current)
  }

  const diff: KeyDiff = diffKeys(role?.keys ?? [], current.keys, order)
  const nameChanged: boolean = role !== null && current.name.trim() !== role.name

  return {
    name: current.name,
    keys: current.keys,
    diff,
    nameChanged,
    dirty: diff.added.length > 0 || diff.removed.length > 0 || nameChanged,
    setName: (name: string): void => setState({ ...current, name }),
    toggle: (key: string, checked: boolean): void => {
      const keys: Set<string> = new Set(current.keys)
      if (checked) {
        keys.add(key)
      } else {
        keys.delete(key)
      }
      setState({ ...current, keys })
    },
    reset: (): void => setState(initialState(role)),
  }
}
