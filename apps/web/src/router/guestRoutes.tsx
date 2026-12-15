// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Route } from 'react-router'

// -- Imports internes --
import { GuestAccountPage } from '@/pages/guest/GuestAccountPage'
import { GuestItemsPage } from '@/pages/guest/GuestItemsPage'
import { GuestPagePage } from '@/pages/guest/GuestPagePage'
import { GuestTicketPage } from '@/pages/guest/GuestTicketPage'
import { ROUTES } from '@/router/constants'
import { RequireGuest } from '@/router/guards/RequireGuest'

/**
 * L'espace invité, hors de la coque et des gardes des membres : son garde n'appelle que les routes de l'invité (ni
 * l'état de l'instance, ni la session des membres), et sa coque ne mène nulle part ailleurs.
 */
export const GUEST_ROUTE: ReactElement = (
  <Route element={<RequireGuest />}>
    <Route
      path={ROUTES.guestHome}
      element={<GuestItemsPage />}
    />
    <Route
      path={ROUTES.guestTicket}
      element={<GuestTicketPage />}
    />
    <Route
      path={ROUTES.guestPage}
      element={<GuestPagePage />}
    />
    <Route
      path={ROUTES.guestAccount}
      element={<GuestAccountPage />}
    />
  </Route>
)
