// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Outlet, useLocation } from 'react-router'
import type { InstanceInfo } from '@jalon/shared'
import type { UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useInstance } from '@/hooks/useInstance'
import { NotConfiguredPage } from '@/pages/setup/NotConfiguredPage'
import { ROUTES } from '@/router/constants'
import { setDefaultTimeZone } from '@/utils/date.utils'

/** Début de l'adresse d'une invitation : seule autre adresse ouverte avant l'installation, pour l'installation par la commande d'invitation. */
const INVITATION_PREFIX: string = '/invitation/'

/**
 * Garde de toutes les routes : tant que l'instance n'est pas installée, toute adresse montre la même page neutre, sauf
 * l'installation elle-même et le lien d'une invitation. Elle ne dit rien de plus et ne mène nulle part. Un état de
 * l'instance que le serveur ne rend pas laisse passer : la page suivante affiche elle-même l'échec.
 */
export const RequireInstance = (): ReactElement => {
  const instance: UseQueryResult<InstanceInfo, Error> = useInstance()
  const { pathname } = useLocation()

  if (instance.isPending) {
    return <LoadingState variant="screen" />
  }
  // Un état illisible (serveur muet) n'est pas « non installée » : l'écran suivant, la session, dit lui-même l'échec.
  if (instance.isError) {
    return <Outlet />
  }
  // Posé pendant le rendu : les écrans qui suivent doivent déjà écrire leurs dates dans le fuseau de l'instance.
  setDefaultTimeZone(instance.data.configured ? instance.data.timezone : undefined)
  if (
    !instance.data.configured &&
    pathname !== ROUTES.setup &&
    !pathname.startsWith(INVITATION_PREFIX)
  ) {
    return <NotConfiguredPage />
  }

  return <Outlet />
}
