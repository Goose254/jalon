// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, useOutletContext } from 'react-router'

// -- Imports internes --
import { visibleSpaceSections } from '@/pages/spaces/settings/spaceSettings.utils'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import { spacePath, spaceSettingsPath } from '@/router/constants'

/** Adresse nue des paramètres : renvoie vers la première section que la personne peut ouvrir. */
export const SpaceSettingsIndex = (): ReactElement => {
  const { space } = useOutletContext<SpaceContext>()
  const first = visibleSpaceSections(space)[0]

  return (
    <Navigate
      to={first === undefined ? spacePath(space.key) : spaceSettingsPath(space.key, first.value)}
      replace
    />
  )
}
