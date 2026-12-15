// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, useOutletContext } from 'react-router'

// -- Imports internes --
import { GuestScopeTab } from '@/pages/guests/GuestScopeTab'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import { spacePath } from '@/router/constants'

/** Section « Invités » des paramètres d'un espace autonome ; sans le droit de gérer les invités, retour à l'espace. */
export const SpaceGuestsTab = (): ReactElement => {
  const { space } = useOutletContext<SpaceContext>()

  if (!space.permissions.includes('project.guests.manage')) {
    return (
      <Navigate
        to={spacePath(space.key)}
        replace
      />
    )
  }

  return <GuestScopeTab scope={{ kind: 'space', id: space.id }} />
}
