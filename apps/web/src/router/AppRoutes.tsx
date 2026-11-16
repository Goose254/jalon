// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'

// -- Imports internes --
import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { InvitationPage } from '@/pages/auth/InvitationPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { HomePage } from '@/pages/home/HomePage'
import { ROUTES } from '@/router/constants'
import { RedirectIfSignedIn } from '@/router/guards/RedirectIfSignedIn'
import { RequireAdmin } from '@/router/guards/RequireAdmin'
import { RequireSession } from '@/router/guards/RequireSession'

export const AppRoutes = (): ReactElement => {
  return (
    <Routes>
      <Route element={<RedirectIfSignedIn />}>
        <Route
          path={ROUTES.signIn}
          element={<SignInPage />}
        />
        <Route
          path={ROUTES.invitation}
          element={<InvitationPage />}
        />
      </Route>
      <Route element={<RequireSession />}>
        <Route element={<AppShell />}>
          <Route
            path={ROUTES.home}
            element={<HomePage />}
          />
          <Route
            path={ROUTES.accountSecurity}
            element={<AccountSecurityPage />}
          />
          <Route element={<RequireAdmin />}>
            <Route
              path={ROUTES.adminUsers}
              element={<AdminUsersPage />}
            />
            <Route
              path={ROUTES.adminAudit}
              element={<AdminAuditPage />}
            />
          </Route>
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <Navigate
            to={ROUTES.home}
            replace
          />
        }
      />
    </Routes>
  )
}
