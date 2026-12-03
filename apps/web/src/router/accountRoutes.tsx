// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Route } from 'react-router'

// -- Imports internes --
import {
  LazyAccountArea,
  LazyAccountSecurityPage,
  LazyNotificationsPage,
  LazyPreferencesPage,
  LazyProfilePage,
} from '@/pages/account/LazyAccountScreens'
import { ACCOUNT_SECTIONS, ROUTES } from '@/router/constants'

/**
 * L'espace « Mon compte » : la zone et ses quatre sections, l'adresse nue ouvrant le profil. Les adresses
 * `/compte/securite` d'avant la zone restent celles de la sécurité.
 */
export const ACCOUNT_ROUTE: ReactElement = (
  <Route
    path={ROUTES.account}
    element={<LazyAccountArea />}
  >
    <Route
      index
      element={
        <Navigate
          to={ACCOUNT_SECTIONS.profile}
          replace
        />
      }
    />
    <Route
      path={ACCOUNT_SECTIONS.profile}
      element={<LazyProfilePage />}
    />
    <Route
      path={ACCOUNT_SECTIONS.security}
      element={<LazyAccountSecurityPage />}
    />
    <Route
      path={ACCOUNT_SECTIONS.notifications}
      element={<LazyNotificationsPage />}
    />
    <Route
      path={ACCOUNT_SECTIONS.preferences}
      element={<LazyPreferencesPage />}
    />
  </Route>
)
