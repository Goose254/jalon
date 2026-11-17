// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'

// -- Imports internes --
import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { AccountSecurityPage } from '@/pages/account/AccountSecurityPage'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { AdminGrantsPage } from '@/pages/admin/grants/AdminGrantsPage'
import { AdminGroupsPage } from '@/pages/admin/groups/AdminGroupsPage'
import { AdminProjectsPage } from '@/pages/admin/projects/AdminProjectsPage'
import { AdminRolesPage } from '@/pages/admin/roles/AdminRolesPage'
import { InvitationPage } from '@/pages/auth/InvitationPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectsPage } from '@/pages/projects/ProjectsPage'
import { ProjectMembersTab } from '@/pages/projects/members/ProjectMembersTab'
import { ProjectOverviewTab } from '@/pages/projects/overview/ProjectOverviewTab'
import { ProjectSettingsTab } from '@/pages/projects/settings/ProjectSettingsTab'
import { PROJECT_TABS, ROUTES } from '@/router/constants'
import { RedirectIfSignedIn } from '@/router/guards/RedirectIfSignedIn'
import { RequirePermission } from '@/router/guards/RequirePermission'
import { RequireSession } from '@/router/guards/RequireSession'
import type { AdminRoute } from '@/router/types'

/** Pages d'administration, chacune avec la permission d'instance qui l'ouvre. */
const ADMIN_ROUTES: readonly AdminRoute[] = [
  { path: ROUTES.adminUsers, permission: 'instance.users.manage', element: <AdminUsersPage /> },
  { path: ROUTES.adminAudit, permission: 'instance.audit.read', element: <AdminAuditPage /> },
  { path: ROUTES.adminRoles, permission: 'instance.roles.manage', element: <AdminRolesPage /> },
  {
    path: ROUTES.adminGroups,
    permission: 'instance.groups.manage',
    element: <AdminGroupsPage />,
  },
  { path: ROUTES.adminGrants, permission: 'instance.roles.manage', element: <AdminGrantsPage /> },
  {
    path: ROUTES.adminProjects,
    permission: 'instance.projects.administer',
    element: <AdminProjectsPage />,
  },
]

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
            element={
              <Navigate
                to={ROUTES.projects}
                replace
              />
            }
          />
          <Route
            path={ROUTES.projects}
            element={<ProjectsPage />}
          />
          <Route
            path={ROUTES.project}
            element={<ProjectPage />}
          >
            <Route
              index
              element={<ProjectOverviewTab />}
            />
            <Route
              path={PROJECT_TABS.settings}
              element={<ProjectSettingsTab />}
            />
            <Route
              path={PROJECT_TABS.members}
              element={<ProjectMembersTab />}
            />
          </Route>
          <Route
            path={ROUTES.accountSecurity}
            element={<AccountSecurityPage />}
          />
          {ADMIN_ROUTES.map(({ path, permission, element }: AdminRoute): ReactElement => (
            <Route
              key={path}
              element={<RequirePermission permission={permission} />}
            >
              <Route
                path={path}
                element={element}
              />
            </Route>
          ))}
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
